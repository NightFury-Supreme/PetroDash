const User = require('../../models/User');
const UserSession = require('../../models/UserSession');
const { setCache, getOrSetCache, deleteCache } = require('../../lib/redis');
const { withLock } = require('../../utils/lock');
const { sendMailTemplate } = require('../../lib/mail');
const { deleteUserAccountAndData } = require('../../services/userDeletionService');
const bcrypt = require('bcryptjs');
const AppError = require('../../utils/AppError');
const { buildIdFilter } = require('../../utils/publicId');
const profileSecurityService = require('./profile.security.service');

class ProfileAccountService {
  async getSessions(userId, currentSessionId) {
    const user = await User.findOne(buildIdFilter(userId)).select('_id publicId').lean();
    if (!user) return [];

    const cacheKey = `user:${user.publicId}:sessions`;
    const sessions = await getOrSetCache(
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

    return sessions.map((s) => ({ ...s, current: s.id === currentSessionId }));
  }

  async revokeSession(userId, id, currentSessionId) {
    const user = await User.findOne(buildIdFilter(userId)).select('_id publicId').lean();
    if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

    return withLock(`user:mutation:${user.publicId}`, 5000, async () => {
      const session = await UserSession.findOne({ ...buildIdFilter(id), userId: user._id }).select('publicId').lean();
      if (!session) throw AppError.notFound('Session not found', 'ERR_NOT_FOUND');
      if (session.publicId === currentSessionId) {
        throw AppError.badRequest('Cannot revoke current session', 'ERR_CANNOT_REVOKE_CURRENT');
      }
      await UserSession.deleteOne({ _id: session._id });
      await Promise.all([
        setCache(`session:valid:${session.publicId}`, false, 3600),
        deleteCache(`user:${user.publicId}:sessions`),
      ]).catch((err) => {
        process.stderr.write(`[profile.account] session cache invalidation failed: ${err?.message || err}\n`);
      });
      return true;
    });
  }

  async deleteAccount(userId, password, tfaCode, confirmation) {
    const user = await User.findOne(buildIdFilter(userId)).select('+passwordHash +tfaSecret +tfaBackupCodes');
    if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

    return withLock(`user:mutation:${user.publicId}`, 15000, async () => {
      const normalizedConfirmation = confirmation !== undefined ? String(confirmation).trim().toLowerCase() : null;
      const needsConfirmation = !user.passwordHash && !user.tfaEnabled;
      if (
        (needsConfirmation && normalizedConfirmation !== 'delete my account') ||
        (normalizedConfirmation !== null && normalizedConfirmation !== 'delete my account')
      ) {
        throw AppError.badRequest('Invalid confirmation phrase', 'ERR_VALIDATION_FAILED');
      }

      if (user.passwordHash) {
        if (!password || !(await bcrypt.compare(password, user.passwordHash))) {
          throw AppError.badRequest('Invalid password', 'ERR_INVALID_PASSWORD');
        }
      }

      if (user.tfaEnabled) {
        if (!tfaCode) throw AppError.badRequest('2FA required', 'ERR_2FA_REQUIRED');
        if (!(await profileSecurityService.verifyUserTfaCode(user, tfaCode))) {
          throw AppError.badRequest('Invalid 2FA code', 'ERR_2FA_INVALID');
        }
      }

      const email = user.email;
      const username = user.username;
      const summary = await deleteUserAccountAndData(user, {
        logPrefix: 'profile.account',
        flushReason: 'account_deleted',
      });

      if (email) {
        await sendMailTemplate({
          to: email,
          templateKey: 'accountDeleted',
          data: { username },
        }).catch((err) => {
          process.stderr.write(`[profile.account] mail template accountDeleted failed: ${err?.message || err}\n`);
        });
      }

      return {
        serversDeleted: summary.serversDeleted,
        pendingServerDeletions: summary.pendingServerDeletions,
        pendingUserDeletion: summary.pendingUserDeletion,
      };
    });
  }
}

module.exports = new ProfileAccountService();
