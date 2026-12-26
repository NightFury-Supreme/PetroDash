const jwt = require('jsonwebtoken');
const User = require('../../models/User');
const VerificationToken = require('../../models/VerificationToken');
const UserCreationService = require('../../services/userCreation');
const { getSettings } = require('../../lib/settings');
const { generateSecureCode, hashString, constantTimeCompare } = require('../../utils/security');
const { sendMailTemplate } = require('../../lib/mail');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const { writeAudit } = require('../../middleware/audit');
const { logUserActivity } = require('../../middleware/userActivity');
const { buildIdFilter } = require('../../utils/publicId');
const AppError = require('../../utils/AppError');
const { incrementAttemptAtomically } = require('./auth.password.service');

async function resolveEmailFromRequest(req) {
  if (req.body?.email && typeof req.body.email === 'string' && req.body.email.includes('@')) {
    return req.body.email.trim().toLowerCase();
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    try {
      const decoded = jwt.verify(authHeader.substring(7), process.env.JWT_SECRET, { algorithms: ['HS256'] });
      if (decoded?.sub) {
        const u = await User.findOne(buildIdFilter(decoded.sub)).select('email').lean();
        if (u?.email) return String(u.email).trim().toLowerCase();
      }
    } catch {
      return null;
    }
  }
  return null;
}

async function resendVerification(req) {
  try {
    const email = await resolveEmailFromRequest(req);
    if (!email) {
      throw AppError.badRequest('Valid email is required', 'ERR_INVALID_PAYLOAD');
    }

    const user = await User.findOne({ email });
    if (!user || user.emailVerified) {
      hashString(generateSecureCode(8));
      return { ok: true };
    }

    const existingToken = await VerificationToken.findOne({
      userId: user._id,
      purpose: 'email_verification',
      usedAt: null,
    }).sort({ createdAt: -1 });
    if (existingToken && Date.now() - existingToken.createdAt.getTime() < 60 * 1000) {
      return { ok: true };
    }

    const verificationCode = generateSecureCode(8);
    const codeHash = hashString(verificationCode);
    const expiresAt = new Date(Date.now() + 1000 * 60 * 15);

    await VerificationToken.deleteMany({ userId: user._id, purpose: 'email_verification', usedAt: null });
    await VerificationToken.create({
      userId: user._id,
      tokenHash: codeHash,
      purpose: 'email_verification',
      expiresAt,
      attempts: 0,
      maxAttempts: 5,
    });

    const settings = await getSettings();
    sendMailTemplate({
      to: user.email,
      templateKey: 'accountCreateWithVerification',
      data: {
        username: user.username,
        verificationCode,
        siteName: settings?.siteName || '',
      },
    }).catch((mailErr) => {
      writeAudit(req, 'auth.email.send_failed', 'auth', user.publicId, {
        template: 'accountCreateWithVerification',
        error: mailErr.message,
      }).catch((audErr) => {
        process.stderr.write(`[Auth] audit write failed: ${audErr.message}\n`);
      });
    });

    await logUserActivity(req, 'auth.email.verify.resent', {
      ip: req.ip,
      userAgent: req.get('User-Agent'),
    }, user.publicId);
    await writeAudit(req, 'auth.email.verify.resent', 'auth', user.publicId, { email });

    return { ok: true };
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw AppError.internal('Failed to send verification code', 'ERR_VERIFY_RESEND_FAILED');
  }
}

async function verifyEmailCode(req, code) {
  try {
    const email = await resolveEmailFromRequest(req);
    if (!email || !code || code.length !== 8) {
      throw AppError.badRequest('Valid email and 8-digit verification code are required', 'ERR_INVALID_PAYLOAD');
    }

    const user = await User.findOne({ email });
    if (!user) {
      throw AppError.badRequest('Invalid or expired verification code', 'ERR_INVALID_CODE');
    }

    if (user.emailVerified) {
      return { ok: true, alreadyVerified: true };
    }

    const codeHash = hashString(code);
    const vt = await VerificationToken.findOne({
      purpose: 'email_verification',
      usedAt: null,
      userId: user._id,
    }).sort({ createdAt: -1 });

    if (!vt) {
      throw AppError.badRequest('Invalid or expired verification code', 'ERR_INVALID_CODE');
    }

    if (vt.lockedUntil && vt.lockedUntil > new Date()) {
      throw AppError.badRequest('Too many failed attempts. Please try again later.', 'ERR_RATE_LIMIT', {
        retryAfter: Math.ceil((vt.lockedUntil - new Date()) / 1000),
      });
    }

    if (vt.expiresAt && vt.expiresAt < new Date()) {
      throw AppError.badRequest('Verification code has expired', 'ERR_TOKEN_EXPIRED');
    }

    if (!constantTimeCompare(vt.tokenHash, codeHash)) {
      const updatedVt = await incrementAttemptAtomically(vt._id);
      if (updatedVt && updatedVt.attempts >= updatedVt.maxAttempts) {
        await writeAudit(req, 'auth.email.verify.locked', 'auth', user.publicId, { email });
        await logUserActivity(req, 'auth.email.verify.locked', { ip: req.ip, userAgent: req.get('User-Agent') }, user.publicId);
        throw AppError.badRequest('Too many failed attempts. Please request a new code.', 'ERR_RATE_LIMIT', { retryAfter: 900 });
      }
      throw AppError.badRequest('Invalid or expired verification code', 'ERR_INVALID_CODE');
    }

    const consumedVt = await VerificationToken.findOneAndUpdate(
      { _id: vt._id, usedAt: null },
      { $set: { usedAt: new Date() } },
      { returnDocument: 'after' }
    );
    if (!consumedVt) {
      throw AppError.badRequest('Invalid or expired verification code', 'ERR_INVALID_CODE');
    }

    user.emailVerified = true;
    await user.save();

    await invalidateUserCaches(user.publicId);
    await UserCreationService.grantReferralRewards(user);

    const changes = { emailVerified: { old: false, new: true } };
    await logUserActivity(req, 'auth.email.verified', {
      method: 'code',
      changes,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
    }, user.publicId);
    await writeAudit(req, 'auth.email.verified', 'auth', user.publicId, { method: 'code', changes });

    return { ok: true };
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw AppError.internal('Failed to verify code', 'ERR_VERIFY_CODE_FAILED');
  }
}

module.exports = {
  resendVerification,
  verifyEmailCode,
};
