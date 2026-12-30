const { extractUserId, setPrivateNoCache } = require('../../../utils/controllerHelpers');
const { writeAudit } = require('../../../middleware/audit');
const { bumpActivityCacheVersions } = require('../../../utils/cacheVersion');
const AppError = require('../../../utils/AppError');

function parseOrThrow(schema, input, code = 'ERR_INVALID_PAYLOAD') {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw AppError.badRequest('Invalid payload', code, parsed.error.flatten());
  }
  return parsed.data;
}

function buildContext(req, isAdmin, requiredPermission = null) {
  return {
    userId: extractUserId(req),
    serverId: req.params.id,
    isAdmin: Boolean(isAdmin),
    actorRole: req?.user?.role || (isAdmin ? 'admin' : 'user'),
    requiredPermission,
  };
}

function makeAction(isAdmin, handler, requiredPermission = null) {
  return async (req, res, next) => {
    try {
      const ctx = buildContext(req, isAdmin, requiredPermission);
      await handler(req, res, ctx);
    } catch (error) {
      next(error);
    }
  };
}

async function auditServerAction(req, isAdmin, action, server, details = {}, statusCode = 200) {
  const eventName = isAdmin ? `admin.server.${action}` : `server.${action}`;
  const ownerPubId = server.owner?.publicId || null;
  const actorPubId = extractUserId(req);
  await writeAudit(req, eventName, 'server', server.publicId, {
    serverId: server.publicId,
    serverName: server.name,
    source: 'dashboard',
    statusCode,
    audience: isAdmin ? 'admin' : 'both',
    ...(isAdmin && ownerPubId ? { ownerId: ownerPubId, targetUserId: ownerPubId } : {}),
    ...details,
  });
  await bumpActivityCacheVersions([ownerPubId, actorPubId]);
}

function sendNoCache(res, data, status = 200) {
  setPrivateNoCache(res);
  return res.status(status).json(data);
}

module.exports = {
  parseOrThrow,
  makeAction,
  auditServerAction,
  sendNoCache,
};
