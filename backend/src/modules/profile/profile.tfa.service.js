const User = require('../../models/User');
const { sendMailTemplate } = require('../../lib/mail');
const { getSettings } = require('../../lib/settings');
const { encryptSecret, decryptSecret } = require('../../lib/crypto');
const { consumeTotpAtomically, consumeBackupCodeAtomically, generateHashedBackupCodes } = require('../auth/auth.tfa');
const { toSafeString } = require('../../utils/safeFields');
const { generateSecret, generateURI, verifySync } = require('otplib');
const qrcode = require('qrcode');
const bcrypt = require('bcryptjs');
const AppError = require('../../utils/AppError');
const { buildIdFilter } = require('../../utils/publicId');
const { getCache, setCache, deleteCache, acquireLock, releaseLock } = require('../../lib/redis');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');

const logMailFailure = (templateKey, err) => {
  process.stderr.write(`[profile.tfa] mail template ${templateKey} failed: ${err?.message || err}\n`);
};

async function verifyUserTfaCode(user, code) {
  const token = toSafeString(code).trim();
  if (!token) return false;
  if (/^\d{6}$/.test(token)) {
    return consumeTotpAtomically(user, token);
  }
  if (/^[a-f0-9]{8}$/i.test(token)) {
    return consumeBackupCodeAtomically(user, token);
  }
  return false;
}

async function setup2FA(userId) {
  const user = await User.findOne(buildIdFilter(userId)).select('email tfaEnabled').lean();
  if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
  if (user.tfaEnabled) throw AppError.badRequest('2FA already enabled', 'ERR_2FA_ALREADY_ENABLED');

  const s = await getSettings();
  const secret = generateSecret();
  const uri = generateURI({ issuer: s?.siteName || '', label: user.email, secret });
  const qr = await qrcode.toDataURL(uri);
  await setCache(`2fa:pending:${userId}`, encryptSecret(secret), 600);
  return { secret, qr };
}

async function verify2FA(userId, code) {
  const lockToken = await acquireLock(`user:mutation:${userId}`, 5000);
  if (!lockToken) {
    throw AppError.conflict('Operation in progress, please retry', 'ERR_CONCURRENT_TRANSACTION');
  }
  try {
    const user = await User.findOne(buildIdFilter(userId));
    if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
    if (user.tfaEnabled) throw AppError.badRequest('2FA already enabled', 'ERR_2FA_ALREADY_ENABLED');

    const cachedSecret = await getCache(`2fa:pending:${userId}`);
    if (!cachedSecret) throw AppError.badRequest('2FA setup expired', 'ERR_2FA_SETUP_EXPIRED');

    let finalSecret;
    try {
      finalSecret = decryptSecret(cachedSecret);
    } catch (decErr) {
      process.stderr.write(`[profile.tfa] failed to decrypt pending 2FA secret: ${decErr?.message || decErr}\n`);
      await deleteCache(`2fa:pending:${userId}`);
      throw AppError.badRequest('2FA setup expired', 'ERR_2FA_SETUP_EXPIRED');
    }

    let isValid = false;
    try {
      isValid = verifySync({ token: code, secret: finalSecret })?.valid === true;
    } catch {
      isValid = false;
    }
    if (!isValid) throw AppError.badRequest('Invalid 2FA code', 'ERR_2FA_INVALID');

    const { plain: backupCodes, hashed: hashedBackupCodes } = generateHashedBackupCodes(8);
    user.tfaEnabled = true;
    user.tfaSecret = encryptSecret(finalSecret);
    user.tfaBackupCodes = hashedBackupCodes;
    user.tfaLastUsedStep = null;
    await user.save();
    await deleteCache(`2fa:pending:${userId}`);
    await invalidateUserCaches(user.publicId);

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

async function disable2FA(userId, password, code) {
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
    if (!(await verifyUserTfaCode(user, code))) {
      throw AppError.badRequest('Invalid 2FA code', 'ERR_2FA_INVALID');
    }

    user.tfaEnabled = false;
    user.tfaSecret = null;
    user.tfaBackupCodes = [];
    user.tfaLastUsedStep = null;
    await user.save();
    await invalidateUserCaches(user.publicId);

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

module.exports = {
  verifyUserTfaCode,
  setup2FA,
  verify2FA,
  disable2FA,
};
