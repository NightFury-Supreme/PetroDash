const { writeAudit } = require('./audit');

async function logUserActivity(req, action, metadata = {}, explicitUserId = null) {
  try {
    if (typeof action === 'string' && action.startsWith('admin.')) {
      return;
    }

    const userId = explicitUserId || req?.user?.publicId || req?.user?.sub || req?.user?.id;
    if (!userId) return;

    const metaCopy = metadata && typeof metadata === 'object' ? { ...metadata } : {};
    metaCopy.audience = metaCopy.audience === 'user' ? 'user' : 'both';
    const callerId = req?.user?.publicId || req?.user?.sub || req?.user?.userId || req?.user?.id;
    const isTargetingOther = Boolean(explicitUserId && callerId && String(explicitUserId) !== String(callerId));

    if (isTargetingOther) {
      delete metaCopy.sessionId;
      delete metaCopy.adminSessionId;
      delete metaCopy.adminIp;
      delete metaCopy.adminUserAgent;
      delete metaCopy.adminId;
      delete metaCopy.adminUsername;
      delete metaCopy.adminRole;

      const resourceType = action.split('.')[0] || 'user';
      const resourceId = metaCopy.resourceId
        || (resourceType === 'ticket' ? metaCopy.ticketId : null)
        || (resourceType === 'server' ? metaCopy.serverId : null)
        || (resourceType === 'subscription' ? metaCopy.subscriptionId : null)
        || String(userId);
      metaCopy.targetUserId = String(userId);
      metaCopy.performedByStaff = true;
      metaCopy.actorRole = req?.user?.role || 'admin';
      metaCopy.actorUsername = req?.user?.username || 'Staff Operator';

      await writeAudit(callerId, action, resourceType, resourceId, metaCopy);
      return;
    }

    const sessionId = req?.user?.sessionId;
    if (sessionId && !metaCopy.sessionId) {
      metaCopy.sessionId = sessionId;
    }

    const resourceType = action.split('.')[0] || 'user';
    const resourceId = metaCopy.resourceId
      || (resourceType === 'ticket' ? metaCopy.ticketId : null)
      || (resourceType === 'server' ? metaCopy.serverId : null)
      || String(userId);
    metaCopy.targetUserId = String(userId);

    await writeAudit(req, action, resourceType, resourceId, metaCopy);
  } catch (err) {
    process.stderr.write(`[UserActivity] logUserActivity failed: ${err.message}\n`);
  }
}

module.exports = { logUserActivity };
