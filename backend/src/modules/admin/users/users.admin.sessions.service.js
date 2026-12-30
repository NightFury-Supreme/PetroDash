const User = require('../../../models/User');
const UserSession = require('../../../models/UserSession');
const AppError = require('../../../utils/AppError');
const { buildIdFilter, isValidEntityId } = require('../../../utils/publicId');
const { getOrSetCache, deleteCache, setCache } = require('../../../lib/redis');
const { withEntityLock } = require('../../../lib/entityLock');
const { extractAdminActor } = require('../../../utils/controllerHelpers');
const { writeAudit } = require('../../../middleware/audit');
const { safeSendEmail } = require('../../../lib/emailNotifications');
const { assertStaffCanManageTarget } = require('../../../lib/roles');

function withUserLock(rawId, fn) {
  return withEntityLock(User, rawId, 'user:mutation', 5000, fn, {
    notFoundMessage: 'User not found',
    notFoundCode: 'ERR_USER_NOT_FOUND',
    errorMessage: 'Operation in progress, please retry',
    errorCode: 'ERR_CONCURRENT_TRANSACTION',
    statusCode: 409,
  });
}

const getUserSessions = async (id, req = null) => {
  if (!isValidEntityId(String(id), 'user')) {
    throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
  }

  const user = await User.findOne(buildIdFilter(id)).select('_id publicId role').lean();
  if (!user) {
    throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
  }
  if (req?.user) assertStaffCanManageTarget(req, user);

  const cacheKey = `admin:user:${user.publicId}:sessions`;
  return getOrSetCache(
    cacheKey,
    async () => {
      const rawSessions = await UserSession.find({ userId: user._id })
        .select('device deviceType browser ip location lastActive createdAt publicId')
        .sort({ lastActive: -1 })
        .lean();

      return rawSessions.map((s) => ({
        id: s.publicId,
        device: s.device || 'Unknown Device',
        deviceType: s.deviceType || 'desktop',
        browser: s.browser || 'Unknown Browser',
        ip: s.ip || 'Unknown IP',
        location: s.location || 'Unknown Location',
        lastActive: s.lastActive,
        createdAt: s.createdAt,
      }));
    },
    15
  );
};

const revokeUserSession = async (req, id, sessionId) => {
  if (!isValidEntityId(String(id), 'user')) {
    throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
  }

  return withUserLock(id, async (canonical) => {
    const user = await User.findById(canonical._id).select('_id publicId role').lean();
    if (!user) {
      throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
    }
    assertStaffCanManageTarget(req, user);

    const session = await UserSession.findOne({ ...buildIdFilter(sessionId), userId: user._id })
      .select('publicId')
      .lean();

    if (!session) {
      throw AppError.notFound('Session not found', 'ERR_SESSION_NOT_FOUND');
    }

    const pubId = session.publicId;
    await UserSession.deleteOne({ publicId: session.publicId });

    try {
      await deleteCache(`session:valid:${pubId}`);
      await setCache(`session:valid:${pubId}`, false, 3600);
      await Promise.all([
        deleteCache(`admin:user:${user.publicId}:sessions`),
        deleteCache(`user:${user.publicId}:sessions`),
      ]);
    } catch (cacheErr) {
      process.stderr.write(`[users.admin.sessions] cache revoke failed for ${pubId}: ${cacheErr?.message || cacheErr}\n`);
    }

    const actor = extractAdminActor(req);

    await writeAudit(req, 'admin.user.session.revoke', 'user', user.publicId, {
      revokedSessionId: pubId,
      targetUserId: user.publicId,
      ...actor,
    });

    return { success: true };
  });
};

const revokeAllUserSessions = async (req, id) => {
  if (!isValidEntityId(String(id), 'user')) {
    throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
  }

  return withUserLock(id, async (canonical) => {
    const user = await User.findById(canonical._id).select('_id publicId email username role').lean();
    if (!user) {
      throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
    }
    assertStaffCanManageTarget(req, user);

    const sessions = await UserSession.find({ userId: user._id }).select('publicId').lean();
    await UserSession.deleteMany({ userId: user._id });

    try {
      await Promise.all(sessions.map((s) => deleteCache(`session:valid:${s.publicId}`)));
      await Promise.all(sessions.map((s) => setCache(`session:valid:${s.publicId}`, false, 3600)));
      await Promise.all([
        deleteCache(`admin:user:${user.publicId}:sessions`),
        deleteCache(`user:${user.publicId}:sessions`),
      ]);
    } catch (cacheErr) {
      process.stderr.write(`[users.admin.sessions] revokeAll cache failed for ${user.publicId}: ${cacheErr?.message || cacheErr}\n`);
    }

    const actor = extractAdminActor(req);

    await writeAudit(req, 'admin.user.sessions.revoke_all', 'user', user.publicId, {
      revokedCount: sessions.length,
      targetUserId: user.publicId,
      ...actor,
    });
    if (user.email && sessions.length > 0) {
      await safeSendEmail('sessionsRevokedByAdmin', user.email, {
        username: user.username || 'User',
      });
    }

    return { success: true, count: sessions.length };
  });
};

module.exports = {
  getUserSessions,
  revokeUserSession,
  revokeAllUserSessions,
};
