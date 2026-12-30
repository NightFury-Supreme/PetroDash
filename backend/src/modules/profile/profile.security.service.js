const User = require('../../models/User');
const UserSession = require('../../models/UserSession');
const VerificationToken = require('../../models/VerificationToken');
const { sendMailTemplate } = require('../../lib/mail');
const { getSettings } = require('../../lib/settings');
const { hashString, constantTimeCompare } = require('../../utils/security');
const { toSafeString } = require('../../utils/safeFields');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const AppError = require('../../utils/AppError');
const { buildIdFilter } = require('../../utils/publicId');
const { setCache, deleteCache, acquireLock, releaseLock } = require('../../lib/redis');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const { syncPanelUser } = require('./profile.sync.service');
const profileTfaService = require('./profile.tfa.service');

const logMailFailure = (templateKey, err) => {
  process.stderr.write(`[profile.security] mail template ${templateKey} failed: ${err?.message || err}\n`);
};

class ProfileSecurityService {
  verifyUserTfaCode(user, code) {
    return profileTfaService.verifyUserTfaCode(user, code);
  }

  async invalidateUserCaches(userId) {
    await invalidateUserCaches(userId);
  }

  async initiateEmailChange(userId, newEmail, password, tfaCode) {
    const cleanEmail = toSafeString(newEmail).trim().toLowerCase();
    if (!cleanEmail) throw AppError.badRequest('Invalid email', 'ERR_INVALID_EMAIL');

    const lockToken = await acquireLock(`user:mutation:${userId}`, 5000);
    if (!lockToken) {
      throw AppError.conflict('Operation in progress, please retry', 'ERR_CONCURRENT_TRANSACTION');
    }
    try {
      const user = await User.findOne(buildIdFilter(userId)).select('+passwordHash +tfaSecret +tfaBackupCodes');
      if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

      if (user.passwordHash) {
        if (!password || !(await bcrypt.compare(password, user.passwordHash))) {
          throw AppError.badRequest('Invalid password', 'ERR_INVALID_PASSWORD');
        }
      }
      if (user.tfaEnabled) {
        if (!tfaCode) throw AppError.badRequest('2FA required', 'ERR_2FA_REQUIRED');
        if (!(await this.verifyUserTfaCode(user, tfaCode))) {
          throw AppError.badRequest('Invalid 2FA code', 'ERR_2FA_INVALID');
        }
      }

      const exists = await User.findOne({ email: { $eq: cleanEmail } }).select('_id').lean();
      if (exists) throw AppError.badRequest('Email already in use', 'ERR_EMAIL_IN_USE');

      const s = await getSettings();
      if (s?.auth?.emailVerification) {
        const code = crypto.randomInt(10000000, 99999999).toString();
        await VerificationToken.deleteMany({ userId: user._id, purpose: 'email_change' });
        await VerificationToken.create({
          userId: user._id,
          tokenHash: hashString(code),
          purpose: 'email_change',
          newEmail: cleanEmail,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        });

        await sendMailTemplate({
          to: cleanEmail,
          templateKey: 'accountCreateWithVerification',
          data: { username: user.username, verificationCode: code },
        });

        return { requiresVerification: true };
      }

      const oldEmail = user.email;
      user.email = cleanEmail;
      await user.save();
      await this.invalidateUserCaches(user.publicId);

      await sendMailTemplate({
        to: oldEmail,
        templateKey: 'emailChanged',
        data: { username: user.username, newEmail: user.email },
      }).catch((err) => logMailFailure('emailChanged', err));

      await syncPanelUser(user);

      return { requiresVerification: false, user, oldEmail };
    } finally {
      await releaseLock(`user:mutation:${userId}`, lockToken);
    }
  }

  async verifyEmailChange(userId, newEmail, code) {
    const cleanEmail = toSafeString(newEmail).trim().toLowerCase();
    const cleanCode = toSafeString(code).trim();
    if (!cleanEmail) throw AppError.badRequest('Invalid email', 'ERR_INVALID_EMAIL');

    const lockToken = await acquireLock(`user:mutation:${userId}`, 5000);
    if (!lockToken) {
      throw AppError.conflict('Operation in progress, please retry', 'ERR_CONCURRENT_TRANSACTION');
    }
    try {
      const user = await User.findOne(buildIdFilter(userId));
      if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

      const tokenRecord = await VerificationToken.findOne({
        userId: user._id,
        purpose: 'email_change',
        newEmail: { $eq: cleanEmail },
        usedAt: null,
      }).sort({ createdAt: -1 });

      if (!tokenRecord || tokenRecord.expiresAt < new Date()) {
        throw AppError.badRequest('Expired', 'ERR_TOKEN_EXPIRED');
      }
      if (tokenRecord.lockedUntil && tokenRecord.lockedUntil > new Date()) {
        throw AppError.badRequest('Rate limit', 'ERR_RATE_LIMIT');
      }

      if (!constantTimeCompare(hashString(cleanCode), tokenRecord.tokenHash)) {
        tokenRecord.attempts += 1;
        if (tokenRecord.attempts >= tokenRecord.maxAttempts) {
          tokenRecord.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
        }
        await tokenRecord.save();
        throw AppError.badRequest('Invalid code', 'ERR_INVALID_CODE');
      }

      const exists = await User.findOne({ email: { $eq: cleanEmail } }).select('publicId').lean();
      if (exists && exists.publicId !== user.publicId) {
        throw AppError.badRequest('In use', 'ERR_EMAIL_IN_USE');
      }

      tokenRecord.usedAt = new Date();
      await tokenRecord.save();

      const oldEmail = user.email;
      user.email = cleanEmail;
      user.emailVerified = true;
      await user.save();
      await this.invalidateUserCaches(user.publicId);

      await sendMailTemplate({
        to: oldEmail,
        templateKey: 'emailChanged',
        data: { username: user.username, newEmail: user.email },
      }).catch((err) => logMailFailure('emailChanged', err));

      await syncPanelUser(user);

      return { user, oldEmail };
    } finally {
      await releaseLock(`user:mutation:${userId}`, lockToken);
    }
  }

  async updatePassword(userId, currentPassword, newPassword, tfaCode, currentSessionId = null) {
    const lockToken = await acquireLock(`user:mutation:${userId}`, 5000);
    if (!lockToken) {
      throw AppError.conflict('Operation in progress, please retry', 'ERR_CONCURRENT_TRANSACTION');
    }
    try {
      const user = await User.findOne(buildIdFilter(userId)).select('+passwordHash +tfaSecret +tfaBackupCodes');
      if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

      if (!user.passwordHash || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
        throw AppError.badRequest('Invalid password', 'ERR_INVALID_PASSWORD');
      }

      if (user.tfaEnabled) {
        if (!tfaCode) throw AppError.badRequest('2FA required', 'ERR_2FA_REQUIRED');
        if (!(await this.verifyUserTfaCode(user, tfaCode))) {
          throw AppError.badRequest('Invalid 2FA', 'ERR_2FA_INVALID');
        }
      }

      const salt = await bcrypt.genSalt(12);
      user.passwordHash = await bcrypt.hash(newPassword, salt);
      await user.save();

      const otherFilter = {
        userId: user._id,
        ...(currentSessionId ? { publicId: { $ne: currentSessionId } } : {}),
      };
      const otherSessions = await UserSession.find(otherFilter).select('publicId').lean();
      if (otherSessions.length > 0) {
        await UserSession.deleteMany(otherFilter);
      }

      await Promise.all([
        this.invalidateUserCaches(user.publicId),
        deleteCache(`user:${user.publicId}:sessions`),
        ...otherSessions.map((sess) => setCache(`session:valid:${sess.publicId}`, false, 3600)),
      ]);

      await sendMailTemplate({
        to: user.email,
        templateKey: 'passwordChanged',
        data: { username: user.username },
      }).catch((err) => logMailFailure('passwordChanged', err));

      return true;
    } finally {
      await releaseLock(`user:mutation:${userId}`, lockToken);
    }
  }

  setup2FA(userId) {
    return profileTfaService.setup2FA(userId);
  }

  verify2FA(userId, code) {
    return profileTfaService.verify2FA(userId, code);
  }

  disable2FA(userId, password, code) {
    return profileTfaService.disable2FA(userId, password, code);
  }
}

module.exports = new ProfileSecurityService();
