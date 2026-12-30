const { resolveClientIp, resolveUserAgent, resolveClientLocation } = require('../utils/clientInfo');
const { generatePublicId } = require('../utils/publicId');
const { extractUserId } = require('../utils/controllerHelpers');
const { EXACT_CATEGORY_MAP } = require('./auditCategories');
const {
  sanitizeMeta,
  enqueueEntry,
  drainQueue,
  flushQueue,
  stopAuditFlush,
  getQueueStats,
} = require('./auditQueue');

function stripQueryString(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return rawPath;
  return rawPath.split('?')[0];
}

async function _flushAuditQueue() {
  await flushQueue();
}

function resolveCategory(action, metaCategory) {
  if (metaCategory) return metaCategory;
  if (EXACT_CATEGORY_MAP[action]) return EXACT_CATEGORY_MAP[action];
  if (action.startsWith('admin.')) return 'admin_activity';
  if (
    action.startsWith('auth.') ||
    action.startsWith('system.') ||
    action.startsWith('server.compliance.') ||
    action.startsWith('server.auto_') ||
    String(action || '').includes('.email.')
  ) {
    return 'system_event';
  }
  if (action.startsWith('server.')) return 'user_activity';
  return 'data_access';
}

function parseHttpStatus(val) {
  return typeof val === 'number' && Number.isInteger(val) && val >= 100 && val <= 599 ? val : undefined;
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
    if (!location && ip && ip !== 'unknown' && ip !== '127.0.0.1' && ip !== '::1') {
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

    const metaStatus = parseHttpStatus(meta.statusCode) ?? parseHttpStatus(meta.status);
    const resObj = reqOrActorId && reqOrActorId.res;
    const resStatus = resObj ? parseHttpStatus(resObj.statusCode) : undefined;
    const usableResStatus = resStatus !== undefined && (resStatus !== 200 || (isSuccess && Boolean(resObj.headersSent))) ? resStatus : undefined;
    const statusCode = metaStatus !== undefined ? metaStatus : usableResStatus;
    const severity = meta.severity || (isSuccess ? 'INFO' : 'ERROR');
    const category = resolveCategory(action, meta.category);
    const audience = meta.audience === 'user' || meta.audience === 'both' ? meta.audience : 'admin';
    delete meta.audience;

    if (!requestId) requestId = meta.requestId;
    if (!sessionId) sessionId = meta.sessionId;
    const resolvedTargetUserId = meta.targetUserId
      ? String(meta.targetUserId)
      : (resourceId && (resourceType === 'user' || resourceType === 'auth' || resourceType === 'user_profile') ? String(resourceId) : null);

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
      audience,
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
  stopAuditFlush,
  _getQueueStats: getQueueStats,
  _enqueueEntryForTest: enqueueEntry,
  _drainQueueForTest: drainQueue,
};
