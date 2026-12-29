const jwt = require('jsonwebtoken');
const User = require('../models/User');
const UserSession = require('../models/UserSession');
const { getCache, setCache } = require('../lib/redis');
const { buildIdFilter } = require('../utils/publicId');
const AppError = require('../utils/AppError');

async function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED'));

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (!payload || (payload.type && payload.type !== 'session')) {
      return next(AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED'));
    }

    const userId = payload.sub || payload.userId || null;
    if (!userId) return next(AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED'));

    const initialCacheKey = `user:auth:${userId}`;
    let u = await getCache(initialCacheKey);
    if (!u) {
      u = await User.findOne(buildIdFilter(userId)).select('_id ban role username publicId').lean();
      if (u && u.publicId) {
        await setCache(`user:auth:${u.publicId}`, { ...u, _id: String(u._id) }, 60);
      }
    }

    if (!u || !u.publicId) return next(AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED'));

    req.user = {
      ...payload,
      id: u.publicId,
      sub: u.publicId,
      userId: u.publicId,
      publicId: u.publicId,
      role: u.role || 'user',
      username: u.username || '',
    };

    const ban = u.ban || {};
    const active = Boolean(ban.isBanned) && (!ban.until || new Date(ban.until) > new Date());
    if (active) {
      return next(
        AppError.forbidden('Account banned', 'ERR_ACCOUNT_BANNED', {
          reason: String(ban.reason || ''),
          until: ban.until || null,
          username: u.username || '',
        })
      );
    }

    if (!payload.sessionId) {
      return next(AppError.unauthorized('Session revoked', 'ERR_SESSION_REVOKED'));
    }

    const sessionCacheKey = `session:valid:${payload.sessionId}`;
    const isSessionValid = await getCache(sessionCacheKey);

    if (isSessionValid === null) {
      const sessionDoc = await UserSession.findOne(buildIdFilter(payload.sessionId))
        .select('publicId userId')
        .lean();

      if (!sessionDoc || String(sessionDoc.userId) !== String(u._id)) {
        await setCache(sessionCacheKey, false, 3600);
        return next(AppError.unauthorized('Session revoked', 'ERR_SESSION_REVOKED'));
      }

      await Promise.all([
        setCache(sessionCacheKey, true, 300),
        sessionDoc.publicId && sessionDoc.publicId !== payload.sessionId
          ? setCache(`session:valid:${sessionDoc.publicId}`, true, 300)
          : Promise.resolve(),
      ]).catch((cacheErr) => {
        process.stderr.write(`[requireAuth] session cache write failed: ${cacheErr.message}\n`);
      });

      UserSession.updateOne({ publicId: sessionDoc.publicId }, { $set: { lastActive: new Date() } }).catch((updErr) => {
        process.stderr.write(`[requireAuth] lastActive update failed: ${updErr.message}\n`);
      });
    } else if (isSessionValid === false) {
      return next(AppError.unauthorized('Session revoked', 'ERR_SESSION_REVOKED'));
    }

    return next();
  } catch (e) {
    if (e instanceof AppError) return next(e);
    if (e.name === 'JsonWebTokenError' || e.name === 'TokenExpiredError') {
      return next(AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED'));
    }
    process.stderr.write(`[requireAuth] error: ${e.message}\n`);
    return next(AppError.internal('Internal server error', 'ERR_INTERNAL_SERVER'));
  }
}

async function requireAdmin(req, res, next) {
  await requireAuth(req, res, (err) => {
    if (err) return next(err);
    if (req.user?.role !== 'admin') {
      return next(AppError.forbidden('Forbidden', 'ERR_FORBIDDEN'));
    }
    next();
  });
}

async function resolveOptionalUserId(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (!payload || (payload.type && payload.type !== 'session') || !payload.sessionId) return null;
    const isSessionValid = await getCache(`session:valid:${payload.sessionId}`);
    if (isSessionValid === false) return null;
    if (isSessionValid === null) {
      const sessionDoc = await UserSession.findOne(buildIdFilter(payload.sessionId)).select('publicId').lean();
      if (!sessionDoc) return null;
    }
    return payload.sub || payload.userId || null;
  } catch {
    return null;
  }
}

module.exports = { requireAuth, requireAdmin, resolveOptionalUserId };
