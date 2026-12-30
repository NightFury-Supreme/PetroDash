const User = require('../../../models/User');
const AppError = require('../../../utils/AppError');
const { isValidEntityId } = require('../../../utils/publicId');
const { deleteCache } = require('../../../lib/redis');
const { withEntityLock } = require('../../../lib/entityLock');
const { invalidateUserCaches } = require('../../../utils/userCacheInvalidation');
const { extractAdminActor } = require('../../../utils/controllerHelpers');
const { writeAudit } = require('../../../middleware/audit');
const { logUserActivity } = require('../../../middleware/userActivity');
const { safeSendEmail, buildActionUrl } = require('../../../lib/emailNotifications');
const { parseProvider, formatPublicOAuthProviders } = require('../../auth/auth.oauth.link');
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
    if (user.email) {
      await safeSendEmail('twoFactorResetByAdmin', user.email, {
        actionUrl: buildActionUrl('/profile'),
      });
    }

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
    assertStaffCanManageTarget(req, user);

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

const unlinkUserOAuth = async (req, id, rawProvider) => {
  if (!isValidEntityId(String(id), 'user')) {
    throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
  }
  const provider = parseProvider(rawProvider);

  return withUserLock(id, async (canonical) => {
    const user = await User.findById(canonical._id).select('publicId email username oauthProviders');
    if (!user) {
      throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
    }
    if (!user.oauthProviders?.[provider]?.id) {
      throw AppError.badRequest('Provider account is not linked', 'ERR_OAUTH_NOT_LINKED');
    }
    const removedId = String(user.oauthProviders[provider].id);
    await User.updateOne({ _id: user._id }, { $unset: { [`oauthProviders.${provider}`]: 1 } });

    const tasks = [invalidateUserDetailCaches(user)];
    if (provider === 'discord') {
      tasks.push(deleteCache(`earn:status:${user.publicId}`), deleteCache(`earn:status:${user._id}`));
    }
    await Promise.all(tasks);

    const updated = await User.findById(user._id).select('oauthProviders').lean();
    const oauthProviders = formatPublicOAuthProviders(updated?.oauthProviders || {});
    const actor = extractAdminActor(req);

    await writeAudit(req, 'admin.user.oauth.unlink', 'user', user.publicId, {
      provider,
      [`${provider}Id`]: removedId,
      targetUserId: user.publicId,
      ...actor,
    });
    await logUserActivity(req, `auth.${provider}.unlinked`, { provider, performedByStaff: true }, user.publicId);
    if (user.email) {
      await safeSendEmail('oauthUnlinkedByAdmin', user.email, {
        provider: provider === 'discord' ? 'Discord' : 'Google',
        actionUrl: buildActionUrl('/profile?tab=linked'),
      });
    }

    return {
      success: true,
      provider,
      oauthProviders,
    };
  });
};

module.exports = {
  resetUser2FA,
  verifyUserEmail,
  unlinkUserOAuth,
};
