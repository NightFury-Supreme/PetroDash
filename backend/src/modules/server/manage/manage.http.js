const { extractUserId, setPrivateNoCache } = require('../../../utils/controllerHelpers');
const { writeAudit } = require('../../../middleware/audit');
const { deleteCachePattern } = require('../../../lib/redis');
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
    ...(isAdmin && ownerPubId ? { ownerId: ownerPubId, targetUserId: ownerPubId } : {}),
    ...details,
  });
  const cacheClears = [deleteCachePattern('admin:logs:*')];
  if (ownerPubId) {
    cacheClears.push(deleteCachePattern(`user:activity:${ownerPubId}:*`));
    cacheClears.push(deleteCachePattern(`admin:users:activity:${ownerPubId}:*`));
  }
  if (actorPubId && actorPubId !== ownerPubId) {
    cacheClears.push(deleteCachePattern(`user:activity:${actorPubId}:*`));
    cacheClears.push(deleteCachePattern(`admin:users:activity:${actorPubId}:*`));
  }
  await Promise.all(cacheClears);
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
