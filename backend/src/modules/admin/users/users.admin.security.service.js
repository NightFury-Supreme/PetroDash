const User = require('../../../models/User');
const AppError = require('../../../utils/AppError');
const { isValidEntityId } = require('../../../utils/publicId');
const { deleteCache } = require('../../../lib/redis');
const { withEntityLock } = require('../../../lib/entityLock');
const { invalidateUserCaches } = require('../../../utils/userCacheInvalidation');
const { extractAdminActor } = require('../../../utils/controllerHelpers');
const { writeAudit } = require('../../../middleware/audit');

function withUserLock(rawId, fn) {
  return withEntityLock(User, rawId, 'user:mutation', 5000, fn, {
    notFoundMessage: 'User not found',
    notFoundCode: 'ERR_USER_NOT_FOUND',
    errorMessage: 'Operation in progress, please retry',
    errorCode: 'ERR_CONCURRENT_TRANSACTION',
    statusCode: 409,
  });
}

const invalidateUserDetailCaches = async (user) => {
  const pubId = user.publicId;
  const tasks = [
    deleteCache(`admin:users:detail:${pubId}:1:5`),
    deleteCache(`admin:users:detail:${pubId}:1:10`),
    deleteCache(`admin:user:${pubId}:sessions`),
    invalidateUserCaches(pubId),
  ];
  await Promise.all(tasks).catch((err) => {
    process.stderr.write(`[users.admin.security] cache invalidation failed for ${pubId}: ${err?.message || err}\n`);
  });
};

const resetUser2FA = async (req, id) => {
  if (!isValidEntityId(String(id), 'user')) {
    throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
  }

  return withUserLock(id, async (canonical) => {
    const user = await User.findById(canonical._id).select('+tfaSecret +tfaBackupCodes');
    if (!user) {
      throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
    }

    user.tfaEnabled = false;
    user.tfaSecret = null;
    user.tfaBackupCodes = [];
    await user.save();

    await deleteCache(`2fa:pending:${user.publicId}`).catch((err) => {
      process.stderr.write(`[users.admin.security] clear 2fa pending failed for ${user.publicId}: ${err?.message || err}\n`);
    });

    await invalidateUserDetailCaches(user);

    const actor = extractAdminActor(req);

    await writeAudit(req, 'admin.user.2fa.reset', 'user', user.publicId, {
      targetUserId: user.publicId,
      ...actor,
    });

    return {
      success: true,
      tfaEnabled: false,
    };
  });
};

const verifyUserEmail = async (req, id, payload = {}) => {
  if (!isValidEntityId(String(id), 'user')) {
    throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
  }

  return withUserLock(id, async (canonical) => {
    const user = await User.findById(canonical._id);
    if (!user) {
      throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
    }

    const verified = typeof payload.verified === 'boolean' ? payload.verified : !user.emailVerified;
    user.emailVerified = verified;
    await user.save();

    await invalidateUserDetailCaches(user);

    const actor = extractAdminActor(req);

    await writeAudit(req, 'admin.user.email.verify', 'user', user.publicId, {
      verified,
      targetUserId: user.publicId,
      ...actor,
    });

    return {
      success: true,
      emailVerified: verified,
    };
  });
};

module.exports = {
  resetUser2FA,
  verifyUserEmail,
};
