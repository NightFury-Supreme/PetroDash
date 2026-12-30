const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { buildIdFilter } = require('../../utils/publicId');
const User = require('../../models/User');
const UserSession = require('../../models/UserSession');
const { getSettings } = require('../../lib/settings');
const { getCache, setCache, deleteCache } = require('../../lib/redis');
const { hashString } = require('../../utils/security');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const { writeAudit } = require('../../middleware/audit');
const { logUserActivity } = require('../../middleware/userActivity');
const AppError = require('../../utils/AppError');
const { assertNotBanned, finalizeLoginSession } = require('./auth.helpers');
const { consumeTotpAtomically, consumeBackupCodeAtomically } = require('./auth.tfa');

const MAX_2FA_ATTEMPTS = 5;
const TFA_LOCK_SECONDS = 300;

async function login(req, { emailOrUsername, password }) {
  const startTime = Date.now();
  let user = null;

  try {
    const s = await getSettings();
    const emailLoginEnabled = s?.auth?.emailLogin ?? true;
    if (!emailLoginEnabled) {
      await writeAudit(req, 'auth.login.failed', 'auth', null, {
        reason: 'email_login_disabled',
        emailOrUsername,
        statusCode: 403,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
      });
      throw AppError.forbidden('Email login is disabled', 'ERR_EMAIL_LOGIN_DISABLED');
    }

    const queryVal = String(emailOrUsername || '').trim();
    user = await User.findOne({
      $or: [{ email: queryVal.toLowerCase() }, { username: queryVal }],
    }).select('+passwordHash');

    if (!user || !user.passwordHash) {
      if (user) req.user = { publicId: user.publicId, role: user.role, username: user.username };
      await writeAudit(req, 'auth.login.failed', 'auth', user?.publicId || null, {
        reason: user ? 'no_password_set' : 'user_not_found',
        emailOrUsername: queryVal,
        userId: user?.publicId || null,
        username: user?.username || null,
        statusCode: 401,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
      });
      throw AppError.unauthorized('Invalid credentials', 'ERR_INVALID_CREDENTIALS');
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      req.user = { publicId: user.publicId, role: user.role, username: user.username };
      await writeAudit(req, 'auth.login.failed', 'auth', user.publicId, {
        reason: 'invalid_password',
        emailOrUsername,
        userId: user.publicId,
        username: user.username,
        statusCode: 401,
        audience: 'both',
        ip: req.ip,
        userAgent: req.get('User-Agent'),
      });
      await logUserActivity(req, 'auth.login.failed', {
        reason: 'invalid_password',
        statusCode: 401,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
      }, user.publicId);
      throw AppError.unauthorized('Invalid credentials', 'ERR_INVALID_CREDENTIALS');
    }

    await assertNotBanned(req, user, emailOrUsername);

    if (user.tfaEnabled) {
      const tempToken = jwt.sign(
        { sub: user.publicId, type: '2fa' },
        process.env.JWT_SECRET,
        { expiresIn: '5m', algorithm: 'HS256' }
      );
      return { requires2FA: true, tempToken };
    }

    return await finalizeLoginSession(req, user, 'email', startTime, { emailOrUsername });
  } catch (e) {
    if (e instanceof AppError) throw e;
    process.stderr.write(`[Auth] login error: ${e.message}\n`);
    await writeAudit(req, 'auth.login.error', 'auth', user?.publicId || null, {
      reason: 'server_error',
      error: e.message,
      emailOrUsername,
      statusCode: 500,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      durationMs: Date.now() - startTime,
    });
    throw AppError.internal('Internal server error', 'ERR_INTERNAL_SERVER');
  }
}

async function login2fa(req, { tempToken, code }) {
  const startTime = Date.now();
  let userId = null;

  try {
    let decoded;
    try {
      decoded = jwt.verify(tempToken, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
      throw AppError.unauthorized('Session expired, please log in again', 'ERR_SESSION_EXPIRED');
    }

    if (decoded.type !== '2fa' || !decoded.sub) {
      throw AppError.unauthorized('Invalid token type', 'ERR_INVALID_TOKEN_TYPE');
    }

    userId = decoded.sub;
    const tokenKey = `2fa:attempts:tok:${hashString(tempToken)}`;
    const userKey = `2fa:attempts:usr:${userId}`;
    const [tokAttempts, usrAttempts] = await Promise.all([getCache(tokenKey), getCache(userKey)]);
    if (Number(tokAttempts || 0) >= MAX_2FA_ATTEMPTS || Number(usrAttempts || 0) >= MAX_2FA_ATTEMPTS * 2) {
      throw AppError.tooManyRequests('Too many failed 2FA attempts. Please log in again.', 'ERR_RATE_LIMIT', {
        retryAfter: TFA_LOCK_SECONDS,
      });
    }

    const user = await User.findOne(buildIdFilter(userId)).select('+tfaSecret +tfaBackupCodes +tfaLastUsedStep');
    if (!user || !user.tfaEnabled) {
      throw AppError.unauthorized('Invalid user or 2FA not enabled', 'ERR_2FA_NOT_ENABLED');
    }

    await assertNotBanned(req, user);

    let isValid = false;
    let usedBackupCode = false;
    const cleanCode = String(code || '').trim();

    if (cleanCode.length === 6) {
      isValid = await consumeTotpAtomically(user, cleanCode);
    } else if (cleanCode.length === 8) {
      isValid = await consumeBackupCodeAtomically(user, cleanCode);
      usedBackupCode = isValid;
    }

    if (!isValid) {
      await Promise.all([
        setCache(tokenKey, Number(tokAttempts || 0) + 1, TFA_LOCK_SECONDS),
        setCache(userKey, Number(usrAttempts || 0) + 1, TFA_LOCK_SECONDS),
      ]);
      req.user = { publicId: user.publicId, role: user.role, username: user.username };
      await writeAudit(req, 'auth.login.failed', 'auth', userId, {
        reason: 'invalid_2fa_code',
        userId,
        statusCode: 401,
        audience: 'both',
        ip: req.ip,
        userAgent: req.get('User-Agent'),
      });
      await logUserActivity(req, 'auth.login.failed', {
        reason: 'invalid_2fa_code',
        statusCode: 401,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
      }, userId);
      throw AppError.unauthorized(
        cleanCode.length === 8 ? 'Invalid backup code' : 'Invalid 2FA code',
        cleanCode.length === 8 ? 'ERR_INVALID_BACKUP_CODE' : 'ERR_INVALID_2FA_CODE'
      );
    }

    await Promise.all([deleteCache(tokenKey), deleteCache(userKey)]);
    return await finalizeLoginSession(req, user, usedBackupCode ? 'email_2fa_backup' : 'email_2fa', startTime);
  } catch (e) {
    if (e instanceof AppError) throw e;
    await writeAudit(req, 'auth.login.error', 'auth', userId, {
      reason: 'server_error',
      error: e.message,
      statusCode: 500,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      durationMs: Date.now() - startTime,
    });
    throw AppError.internal('Internal server error', 'ERR_INTERNAL_SERVER');
  }
}

async function logout(req) {
  const startTime = Date.now();
  try {
    let user = null;
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      let decoded = null;
      try {
        decoded = jwt.verify(authHeader.substring(7), process.env.JWT_SECRET, { algorithms: ['HS256'] });
      } catch {
        decoded = null;
      }

      if (decoded?.sub) {
        user = await User.findOne(buildIdFilter(String(decoded.sub))).lean();
        if (decoded.sessionId) {
          const session = await UserSession.findOneAndDelete(buildIdFilter(decoded.sessionId)).lean();
          await Promise.all([
            setCache(`session:valid:${decoded.sessionId}`, false, 3600),
            session?.publicId && session.publicId !== decoded.sessionId
              ? setCache(`session:valid:${session.publicId}`, false, 3600)
              : Promise.resolve(),
            user?.publicId ? deleteCache(`user:${user.publicId}:sessions`) : Promise.resolve(),
          ]).catch((cacheErr) => {
            process.stderr.write(`[Auth] logout cache clear failed: ${cacheErr.message}\n`);
          });
          req.sessionId = decoded.sessionId;
        }
        if (user?.publicId) {
          await invalidateUserCaches(user.publicId);
        }
      }

      if (user) {
        req.user = {
          id: user.publicId,
          sub: user.publicId,
          userId: user.publicId,
          publicId: user.publicId,
          role: user.role,
          username: user.username,
          sessionId: req.sessionId || null,
        };
      }
    }

    if (user?.publicId) {
      await logUserActivity(req, 'auth.logout', {
        ip: req.ip,
        userAgent: req.get('User-Agent'),
      }, user.publicId);
    }

    await writeAudit(req, 'auth.logout', 'auth', user?.publicId || null, {
      userId: user?.publicId || null,
      email: user?.email || null,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      durationMs: Date.now() - startTime,
      sessionId: req.sessionId || null,
    });

    return { ok: true, code: 'LOGGED_OUT_SUCCESS' };
  } catch (error) {
    await writeAudit(req, 'auth.logout.error', 'auth', null, {
      reason: 'server_error',
      error: error.message,
      statusCode: 500,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      durationMs: Date.now() - startTime,
    });
    throw AppError.internal('Internal server error', 'ERR_INTERNAL_SERVER');
  }
}

module.exports = {
  login,
  login2fa,
  logout,
};
