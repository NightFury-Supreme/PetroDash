const User = require('../../models/User');
const VerificationToken = require('../../models/VerificationToken');
const { sendMailTemplate } = require('../../lib/mail');
const { getSettings } = require('../../lib/settings');
const { hashString } = require('../../utils/security');
const { consumeTotpAtomically, consumeBackupCodeAtomically, generateHashedBackupCodes } = require('../auth/auth.tfa');
const { toSafeString } = require('../../utils/safeFields');
const { generateSecret, generateURI, verifySync } = require('otplib');
const qrcode = require('qrcode');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const AppError = require('../../utils/AppError');
const { buildIdFilter } = require('../../utils/publicId');
const { getCache, setCache, deleteCache, acquireLock, releaseLock } = require('../../lib/redis');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const { syncPanelUser } = require('./profile.sync.service');

const logMailFailure = (templateKey, err) => {
  process.stderr.write(`[profile.security] mail template ${templateKey} failed: ${err?.message || err}\n`);
};

class ProfileSecurityService {
  async verifyUserTfaCode(user, code, consumeBackup = false) {
    const token = toSafeString(code).trim();
    if (!token) return false;

    if (/^\d{6}$/.test(token)) {
      return consumeTotpAtomically(user, token);
    }

    if (/^[a-f0-9]{8}$/i.test(token)) {
      if (consumeBackup) {
        return consumeBackupCodeAtomically(user, token);
      }
      const res = await consumeBackupCodeAtomically(user, token);
      return res;
    }
    return false;
  }

  async invalidateUserCaches(userId) {
    await invalidateUserCaches(userId);
  }

  async initiateEmailChange(userId, newEmail) {
    const cleanEmail = toSafeString(newEmail).trim().toLowerCase();
    if (!cleanEmail) throw AppError.badRequest('Invalid email', 'ERR_INVALID_EMAIL');

    const lockToken = await acquireLock(`user:mutation:${userId}`, 5000);
    if (!lockToken) {
      throw AppError.conflict('Operation in progress, please retry', 'ERR_CONCURRENT_TRANSACTION');
    }
    try {
      const user = await User.findOne(buildIdFilter(userId));
      if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

      const exists = await User.findOne({ email: { $eq: cleanEmail } }).select('_id').lean();
      if (exists) throw AppError.badRequest('Email already in use', 'ERR_EMAIL_IN_USE');

      const s = await getSettings();
      if (s?.requireEmailVerification) {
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

      if (hashString(cleanCode) !== tokenRecord.tokenHash) {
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

  async updatePassword(userId, currentPassword, newPassword, tfaCode) {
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
        if (!(await this.verifyUserTfaCode(user, tfaCode, true))) {
          throw AppError.badRequest('Invalid 2FA', 'ERR_2FA_INVALID');
        }
      }

      const salt = await bcrypt.genSalt(10);
      user.passwordHash = await bcrypt.hash(newPassword, salt);
      await user.save();
      await this.invalidateUserCaches(user.publicId);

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

  async setup2FA(userId) {
    const user = await User.findOne(buildIdFilter(userId)).select('email tfaEnabled').lean();
    if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
    if (user.tfaEnabled) throw AppError.badRequest('2FA already enabled', 'ERR_2FA_ALREADY_ENABLED');

    const s = await getSettings();
    const secret = generateSecret();
    const uri = generateURI({ issuer: s?.siteName || '', label: user.email, secret });
    const qr = await qrcode.toDataURL(uri);
    await setCache(`2fa:pending:${userId}`, secret, 600);
    return { secret, qr };
  }

  async verify2FA(userId, secret, code) {
    const lockToken = await acquireLock(`user:mutation:${userId}`, 5000);
    if (!lockToken) {
      throw AppError.conflict('Operation in progress, please retry', 'ERR_CONCURRENT_TRANSACTION');
    }
    try {
      const user = await User.findOne(buildIdFilter(userId));
      if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

      let finalSecret = secret;
      if (!finalSecret) {
        finalSecret = await getCache(`2fa:pending:${userId}`);
      }
      if (!finalSecret) throw AppError.badRequest('2FA setup expired', 'ERR_2FA_SETUP_EXPIRED');

      let isValid = false;
      try {
        isValid = verifySync({ token: code, secret: finalSecret })?.valid === true;
      } catch (_verifyErr) {
        isValid = false;
      }
      if (!isValid) throw AppError.badRequest('Invalid 2FA code', 'ERR_2FA_INVALID');

      const { plain: backupCodes, hashed: hashedBackupCodes } = generateHashedBackupCodes(8);
      user.tfaEnabled = true;
      user.tfaSecret = finalSecret;
      user.tfaBackupCodes = hashedBackupCodes;
      user.tfaLastUsedStep = null;
      await user.save();
      await deleteCache(`2fa:pending:${userId}`);
      await this.invalidateUserCaches(user.publicId);

      await sendMailTemplate({
        to: user.email,
        templateKey: 'twoFactorEnabled',
        data: { username: user.username },
      }).catch((err) => logMailFailure('twoFactorEnabled', err));

      return backupCodes;
    } finally {
      await releaseLock(`user:mutation:${userId}`, lockToken);
    }
  }

  async disable2FA(userId, password, code) {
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
      if (!(await this.verifyUserTfaCode(user, code, true))) {
        throw AppError.badRequest('Invalid 2FA code', 'ERR_2FA_INVALID');
      }

      user.tfaEnabled = false;
      user.tfaSecret = null;
      user.tfaBackupCodes = [];
      user.tfaLastUsedStep = null;
      await user.save();
      await this.invalidateUserCaches(user.publicId);

      await sendMailTemplate({
        to: user.email,
        templateKey: 'twoFactorDisabled',
        data: { username: user.username },
      }).catch((err) => logMailFailure('twoFactorDisabled', err));

      return true;
    } finally {
      await releaseLock(`user:mutation:${userId}`, lockToken);
    }
  }
}

module.exports = new ProfileSecurityService();
