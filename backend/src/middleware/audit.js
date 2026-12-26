const AuditLog = require('../models/AuditLog');
const { resolveClientIp, resolveUserAgent, resolveClientLocation } = require('../utils/clientInfo');
const { generatePublicId } = require('../utils/publicId');
const { extractUserId } = require('../utils/controllerHelpers');
const { EXACT_CATEGORY_MAP } = require('./auditCategories');

const MAX_QUEUE_SIZE = 5000;
const logQueue = [];
let isFlushing = false;

const SENSITIVE_SUBSTRINGS = [
  'authorization',
  'password',
  'passwd',
  'secret',
  'token',
  'apikey',
  'api_key',
  'backupcode',
  'verificationcode',
  'resetcode',
  'smtppass',
  'cookie',
  'jwt',
  'totp',
  'twofactor',
  'tfa',
  'privatekey',
  'creditcard',
  'cvv',
];

const EXACT_SENSITIVE_KEYS = new Set(['auth', 'key', 'pass']);

function isSensitiveKey(key) {
  const lower = String(key || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (!lower) return false;
  if (EXACT_SENSITIVE_KEYS.has(lower)) return true;
  return SENSITIVE_SUBSTRINGS.some((sub) => lower.includes(sub));
}

function stripQueryString(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return rawPath;
  return rawPath.split('?')[0];
}

function sanitizeMeta(meta) {
  try {
    if (!meta || typeof meta !== 'object') return meta;
    return JSON.parse(
      JSON.stringify(meta, (k, v) => {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') return undefined;
        if (k && isSensitiveKey(k)) return '[redacted]';
        if (typeof v === 'string' && v.length > 5000) return `${v.substring(0, 5000)}... [TRUNCATED]`;
        return v;
      })
    );
  } catch (sanitizeErr) {
    process.stderr.write(`[Audit] sanitizeMeta failed: ${sanitizeErr.message}\n`);
    return {};
  }
}

async function flushQueue() {
  if (isFlushing || logQueue.length === 0) return;
  isFlushing = true;
  const batch = logQueue.splice(0, logQueue.length);
  try {
    await AuditLog.insertMany(batch, { ordered: false });
  } catch (flushErr) {
    process.stderr.write(`[Audit] insertMany failed (${batch.length} entries): ${flushErr.message}\n`);
  } finally {
    isFlushing = false;
  }
}

setInterval(() => {
  flushQueue().catch((err) => {
    process.stderr.write(`[Audit] scheduled flush error: ${err.message}\n`);
  });
}, 5000).unref();

async function _flushAuditQueue() {
  await flushQueue();
}

function enqueueEntry(entry) {
  if (logQueue.length >= MAX_QUEUE_SIZE) {
    logQueue.shift();
    process.stderr.write('[Audit] queue full; dropped oldest entry\n');
  }
  logQueue.push(entry);
}

async function writeAudit(reqOrActorId, action, resourceTypeOrDetails, resourceIdOrDetails, detailsOrUndefined) {
  try {
    let actorId;
    let actorRole;
    let actorUsername;
    let resourceType;
    let resourceId;
    let rawMeta;
    let ip;
    let userAgent;
    let requestId;
    let sessionId;

    if (
      reqOrActorId &&
      typeof reqOrActorId === 'object' &&
      (reqOrActorId.headers || reqOrActorId.ip || reqOrActorId.socket || reqOrActorId.user)
    ) {
      const req = reqOrActorId;
      if (!req._auditedActions) req._auditedActions = new Set();
      if (req._auditedActions.has(action)) return;
      req._auditedActions.add(action);
      actorId = extractUserId(req);
      actorRole = req.user?.role || 'user';
      actorUsername = req.user?.username || 'unknown';
      sessionId = req.user?.sessionId;
      resourceType = resourceTypeOrDetails;
      resourceId = resourceIdOrDetails;
      rawMeta = detailsOrUndefined && typeof detailsOrUndefined === 'object' ? detailsOrUndefined : {};
      ip = resolveClientIp(req, rawMeta);
      userAgent = resolveUserAgent(req, rawMeta);
      requestId = req.requestId;
      req._auditLogged = true;
    } else {
      actorId = reqOrActorId;
      if (resourceIdOrDetails !== undefined) {
        rawMeta = detailsOrUndefined && typeof detailsOrUndefined === 'object' ? detailsOrUndefined : {};
        actorRole = rawMeta.actorRole || 'system';
        actorUsername = rawMeta.actorUsername || 'system';
        resourceType = resourceTypeOrDetails;
        resourceId = resourceIdOrDetails;
      } else {
        rawMeta = resourceTypeOrDetails && typeof resourceTypeOrDetails === 'object' ? resourceTypeOrDetails : {};
        actorRole = rawMeta.actorRole || 'system';
        actorUsername = rawMeta.actorUsername || 'system';
        resourceType = rawMeta.resourceType || 'system';
        resourceId = rawMeta.itemId || null;
      }
      ip = rawMeta.ip;
      userAgent = rawMeta.userAgent;
      requestId = rawMeta.requestId;
    }

    const meta = { ...rawMeta };
    delete meta.actorRole;
    delete meta.actorUsername;

    let location = meta.location || reqOrActorId?.userSession?.location || null;
    if (!location && ip && ip !== 'unknown' && ip !== '127.0.0.1') {
      try {
        location = await resolveClientLocation(reqOrActorId, ip);
      } catch (locErr) {
        process.stderr.write(`[Audit] resolveClientLocation failed: ${locErr.message}\n`);
      }
    }

    const httpMethod = (reqOrActorId && reqOrActorId.method) || meta.method;
    const reqPath = stripQueryString((reqOrActorId && (reqOrActorId.originalUrl || reqOrActorId.url)) || meta.path);
    const durationMs = meta.durationMs;
    const responsePreview = meta.responsePreview;
    const isFailureAction = /(?:^|[._-])(failed|fail|error)$/i.test(String(action || ''));
    const isSuccess = meta.success !== undefined
      ? meta.success
      : (!isFailureAction && meta.severity !== 'ERROR' && meta.severity !== 'CRITICAL');

    const parseHttpStatus = (val) =>
      typeof val === 'number' && Number.isInteger(val) && val >= 100 && val <= 599 ? val : undefined;
    const metaStatus = parseHttpStatus(meta.statusCode) ?? parseHttpStatus(meta.status);
    const resObj = reqOrActorId && reqOrActorId.res;
    const resStatus = resObj ? parseHttpStatus(resObj.statusCode) : undefined;
    const usableResStatus =
      resStatus !== undefined && (resStatus !== 200 || (isSuccess && Boolean(resObj.headersSent)))
        ? resStatus
        : undefined;
    const statusCode = metaStatus !== undefined ? metaStatus : usableResStatus;

    const severity = meta.severity || (isSuccess ? 'INFO' : 'ERROR');

    let category = meta.category || EXACT_CATEGORY_MAP[action];
    if (!category) {
      if (action.startsWith('admin.')) category = 'admin_activity';
      else if (
        action.startsWith('auth.') ||
        action.startsWith('system.') ||
        action.startsWith('server.compliance.') ||
        action.startsWith('server.auto_') ||
        String(action || '').includes('.email.')
      ) {
        category = 'system_event';
      } else if (action.startsWith('server.')) {
        category = 'user_activity';
      } else {
        category = 'data_access';
      }
    }

    if (!requestId) requestId = meta.requestId;
    if (!sessionId) sessionId = meta.sessionId;

    let resolvedTargetUserId = null;
    if (meta.targetUserId) {
      resolvedTargetUserId = String(meta.targetUserId);
    } else if (resourceId && (resourceType === 'user' || resourceType === 'auth' || resourceType === 'user_profile')) {
      resolvedTargetUserId = String(resourceId);
    }

    delete meta.targetUserId;
    delete meta.userId;
    delete meta.sessionId;
    delete meta.ip;
    delete meta.userAgent;
    delete meta.location;
    delete meta.statusCode;
    if (typeof meta.status === 'number') delete meta.status;

    enqueueEntry({
      publicId: generatePublicId('auditLog'),
      actorId,
      actorRole,
      actorUsername,
      action,
      resourceType,
      resourceId,
      targetUserId: resolvedTargetUserId,
      meta: sanitizeMeta(meta),
      success: isSuccess,
      ip,
      location,
      userAgent,
      method: httpMethod,
      path: reqPath,
      statusCode,
      durationMs,
      responsePreview,
      severity,
      category,
      requestId,
      sessionId,
    });
  } catch (auditError) {
    process.stderr.write(`[Audit] writeAudit failed: ${auditError.message}\n`);
  }
}

module.exports = {
  writeAudit,
  sanitizeMeta,
  stripQueryString,
  flushAuditQueue: flushQueue,
  _flushAuditQueue,
};
