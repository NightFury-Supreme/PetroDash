const bcrypt = require('bcryptjs');
const User = require('../../models/User');
const UserSession = require('../../models/UserSession');
const VerificationToken = require('../../models/VerificationToken');
const { getSettings } = require('../../lib/settings');
const { generateSecureCode, hashString, constantTimeCompare, validatePasswordStrength } = require('../../utils/security');
const { sendMailTemplate } = require('../../lib/mail');
const { setCache } = require('../../lib/redis');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const { writeAudit } = require('../../middleware/audit');
const { logUserActivity } = require('../../middleware/userActivity');
const AppError = require('../../utils/AppError');

async function incrementAttemptAtomically(tokenId) {
  const updated = await VerificationToken.findOneAndUpdate(
    { _id: tokenId, usedAt: null },
    [
      { $set: { attempts: { $add: [{ $ifNull: ['$attempts', 0] }, 1] } } },
      {
        $set: {
          lockedUntil: {
            $cond: [
              { $gte: ['$attempts', { $ifNull: ['$maxAttempts', 5] }] },
              new Date(Date.now() + 15 * 60 * 1000),
              '$lockedUntil',
            ],
          },
        },
      },
    ],
    { returnDocument: 'after' }
  );
  return updated;
}

async function forgotPassword(req, { email }) {
  try {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      hashString(generateSecureCode(8));
      return { ok: true };
    }

    const resetCode = generateSecureCode(8);
    const codeHash = hashString(resetCode);
    const expiresAt = new Date(Date.now() + 1000 * 60 * 15);

    await VerificationToken.deleteMany({ userId: user._id, purpose: 'password_reset', usedAt: null });
    await VerificationToken.create({
      userId: user._id,
      tokenHash: codeHash,
      purpose: 'password_reset',
      expiresAt,
      attempts: 0,
      maxAttempts: 5,
    });

    const settings = await getSettings();
    sendMailTemplate({
      to: user.email,
      templateKey: 'passwordReset',
      data: {
        username: user.username,
        resetCode,
        siteName: settings?.siteName || '',
      },
    }).catch((mailErr) => {
      writeAudit(req, 'auth.email.send_failed', 'auth', user.publicId, {
        template: 'passwordReset',
        error: mailErr.message,
      }).catch((audErr) => {
        process.stderr.write(`[Auth] audit write failed: ${audErr.message}\n`);
      });
    });

    await logUserActivity(req, 'auth.password.reset.requested', {
      ip: req.ip,
      userAgent: req.get('User-Agent'),
    }, user.publicId);
    await writeAudit(req, 'auth.password.reset.requested', 'auth', user.publicId, { email: normalizedEmail });

    return { ok: true };
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw AppError.internal('Failed to initiate password reset', 'ERR_PASSWORD_RESET_FAILED');
  }
}

async function resetPassword(req, { email, code, newPassword }) {
  try {
    const passwordValidation = validatePasswordStrength(newPassword);
    if (!passwordValidation.isValid) {
      throw AppError.badRequest('Password does not meet security requirements', 'ERR_INVALID_PASSWORD', passwordValidation.errors);
    }

    const normalizedEmail = String(email || '').trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      throw AppError.badRequest('Invalid or expired code', 'ERR_INVALID_CODE');
    }

    const codeHash = hashString(code);
    const vt = await VerificationToken.findOne({ purpose: 'password_reset', usedAt: null, userId: user._id }).sort({ createdAt: -1 });
    if (!vt) {
      throw AppError.badRequest('Invalid or expired code', 'ERR_INVALID_CODE');
    }

    if (vt.lockedUntil && vt.lockedUntil > new Date()) {
      throw AppError.badRequest('Too many failed attempts. Please request a new code.', 'ERR_RATE_LIMIT', {
        retryAfter: Math.ceil((vt.lockedUntil - new Date()) / 1000),
      });
    }

    if (vt.expiresAt && vt.expiresAt < new Date()) {
      throw AppError.badRequest('Code has expired', 'ERR_TOKEN_EXPIRED');
    }

    if (!constantTimeCompare(vt.tokenHash, codeHash)) {
      const updatedVt = await incrementAttemptAtomically(vt._id);
      if (updatedVt && updatedVt.attempts >= updatedVt.maxAttempts) {
        await writeAudit(req, 'auth.password.reset.locked', 'auth', user.publicId, { email: normalizedEmail });
        await logUserActivity(req, 'auth.password.reset.locked', { ip: req.ip, userAgent: req.get('User-Agent') }, user.publicId);
        throw AppError.badRequest('Too many failed attempts. Please request a new code.', 'ERR_RATE_LIMIT', { retryAfter: 900 });
      }
      throw AppError.badRequest('Invalid or expired code', 'ERR_INVALID_CODE');
    }

    const consumedVt = await VerificationToken.findOneAndUpdate(
      { _id: vt._id, usedAt: null },
      { $set: { usedAt: new Date() } },
      { returnDocument: 'after' }
    );
    if (!consumedVt) {
      throw AppError.badRequest('Invalid or expired code', 'ERR_INVALID_CODE');
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    await user.save();

    await VerificationToken.deleteMany({
      userId: user._id,
      purpose: 'password_reset',
      usedAt: null,
      _id: { $ne: vt._id },
    });

    const sessions = await UserSession.find({ userId: user._id }).select('publicId').lean();
    await Promise.all(sessions.map((s) => setCache(`session:valid:${s.publicId}`, false, 3600)));
    await UserSession.deleteMany({ userId: user._id });
    await invalidateUserCaches(user.publicId);

    const changes = { password: { old: '********', new: '********' } };
    await logUserActivity(req, 'auth.password.reset.success', {
      changes,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
    }, user.publicId);
    await writeAudit(req, 'auth.password.reset.success', 'auth', user.publicId, { changes });

    return { ok: true, code: 'PASSWORD_RESET_SUCCESS' };
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw AppError.internal('Failed to reset password', 'ERR_PASSWORD_RESET_FAILED');
  }
}

module.exports = {
  forgotPassword,
  resetPassword,
  incrementAttemptAtomically,
};
