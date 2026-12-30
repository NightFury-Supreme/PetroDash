const User = require('../../models/User');
const { acquireLock, releaseLock, getCache, setCache } = require('../../lib/redis');
const { checkUserExists } = require('../../services/pterodactyl');
const { getPanelBaseUrl } = require('../../services/pterodactylHttp');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const AppError = require('../../utils/AppError');
const { buildIdFilter } = require('../../utils/publicId');
const { toSafeString } = require('../../utils/safeFields');
const { syncPanelUser } = require('./profile.sync.service');
const profileSecurityService = require('./profile.security.service');
const profileAccountService = require('./profile.account.service');

class ProfileService {
  async checkUsernameAvailability(username) {
    const cleanUsername = toSafeString(username).trim();
    if (!cleanUsername || !/^[a-zA-Z0-9_-]{3,30}$/.test(cleanUsername)) return false;
    const user = await User.findOne({ username: { $eq: cleanUsername } })
      .collation({ locale: 'en', strength: 2 })
      .select('_id')
      .lean();
    if (user) return false;
    if (process.env.PTERO_APP_API_KEY && getPanelBaseUrl()) {
      const cacheKey = `username:ptero_exists:${cleanUsername.toLowerCase()}`;
      const cached = await getCache(cacheKey).catch((cacheErr) => {
        process.stderr.write(`[Profile] checkUsernameAvailability cache read failed: ${cacheErr?.message || cacheErr}\n`);
        return null;
      });
      if (typeof cached === 'boolean') return !cached;
      try {
        const pteroCheck = await checkUserExists(null, cleanUsername);
        const exists = Boolean(pteroCheck?.usernameExists);
        await setCache(cacheKey, exists, 15).catch((cacheErr) => {
          process.stderr.write(`[Profile] checkUsernameAvailability cache write failed: ${cacheErr?.message || cacheErr}\n`);
        });
        if (exists) return false;
      } catch (pteroErr) {
        process.stderr.write(`[Profile] checkUsernameAvailability panel check failed: ${pteroErr?.message || pteroErr}\n`);
      }
    }
    return true;
  }

  async invalidateUserCaches(userId) {
    await invalidateUserCaches(userId);
  }

  async syncPanelUser(user) {
    return syncPanelUser(user);
  }

  async updateProfile(userId, { username, firstName, lastName }) {
    const lockToken = await acquireLock(`user:mutation:${userId}`, 5000);
    if (!lockToken) {
      throw AppError.conflict('Operation in progress, please retry', 'ERR_CONCURRENT_TRANSACTION');
    }
    try {
      const user = await User.findOne(buildIdFilter(userId));
      if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

      const cleanUsername = username !== undefined ? toSafeString(username).trim() : undefined;
      if (cleanUsername && cleanUsername !== user.username) {
        const exists = await User.findOne({ _id: { $ne: user._id }, username: { $eq: cleanUsername } })
          .collation({ locale: 'en', strength: 2 })
          .select('_id')
          .lean();
        if (exists) throw AppError.badRequest('Username already in use', 'ERR_USERNAME_IN_USE');
        if (
          cleanUsername.toLowerCase() !== (user.username || '').toLowerCase() &&
          process.env.PTERO_APP_API_KEY &&
          getPanelBaseUrl()
        ) {
          let panelExists = false;
          try {
            const pteroCheck = await checkUserExists(null, cleanUsername, user.pterodactylUserId);
            panelExists = Boolean(pteroCheck?.usernameExists);
          } catch (pteroErr) {
            process.stderr.write(`[Profile] updateProfile panel check failed: ${pteroErr?.message || pteroErr}\n`);
          }
          if (panelExists) {
            throw AppError.conflict('Username already exists in Pterodactyl panel', 'ERR_PTERO_USERNAME_EXISTS');
          }
        }
      }

      const oldValues = { username: user.username, firstName: user.firstName, lastName: user.lastName };
      if (cleanUsername !== undefined) user.username = cleanUsername;
      if (firstName !== undefined) user.firstName = toSafeString(firstName).trim();
      if (lastName !== undefined) user.lastName = toSafeString(lastName).trim();

      await user.save();
      await this.invalidateUserCaches(user.publicId);
      if (username || firstName || lastName) await this.syncPanelUser(user);

      return {
        user,
        changes: {
          old: oldValues,
          new: { username: user.username, firstName: user.firstName, lastName: user.lastName },
        },
      };
    } finally {
      await releaseLock(`user:mutation:${userId}`, lockToken);
    }
  }

  verifyUserTfaCode(user, code) {
    return profileSecurityService.verifyUserTfaCode(user, code);
  }

  initiateEmailChange(userId, newEmail, password, tfaCode) {
    return profileSecurityService.initiateEmailChange(userId, newEmail, password, tfaCode);
  }

  verifyEmailChange(userId, newEmail, code) {
    return profileSecurityService.verifyEmailChange(userId, newEmail, code);
  }

  updatePassword(userId, currentPassword, newPassword, tfaCode, currentSessionId) {
    return profileSecurityService.updatePassword(userId, currentPassword, newPassword, tfaCode, currentSessionId);
  }

  setup2FA(userId) {
    return profileSecurityService.setup2FA(userId);
  }

  verify2FA(userId, code) {
    return profileSecurityService.verify2FA(userId, code);
  }

  disable2FA(userId, password, code) {
    return profileSecurityService.disable2FA(userId, password, code);
  }

  getSessions(userId, currentSessionId) {
    return profileAccountService.getSessions(userId, currentSessionId);
  }

  revokeSession(userId, id, currentSessionId) {
    return profileAccountService.revokeSession(userId, id, currentSessionId);
  }

  deleteAccount(userId, password, tfaCode, confirmation) {
    return profileAccountService.deleteAccount(userId, password, tfaCode, confirmation);
  }
}

const profileService = new ProfileService();

module.exports = profileService;
module.exports.profileService = profileService;
