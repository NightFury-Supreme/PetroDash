const jwt = require('jsonwebtoken');
const User = require('../models/User');
const UserSession = require('../models/UserSession');
const { getCacheMany, setCache } = require('../lib/redis');
const { buildIdFilter } = require('../utils/publicId');
const AppError = require('../utils/AppError');
const { isAdminRole, isStaffOrAdmin } = require('../lib/roles');

const USER_AUTH_TTL_SECONDS = 60;
const SESSION_VALID_TTL_SECONDS = 300;
const SESSION_REVOKED_TTL_SECONDS = 3600;
const userAuthInFlight = new Map();

function fetchUserAuthCoalesced(userId) {
  const key = String(userId);
  if (userAuthInFlight.has(key)) return userAuthInFlight.get(key);
  const promise = (async () => {
    try {
      const doc = await User.findOne(buildIdFilter(userId)).select('_id ban role username publicId').lean();
      if (doc && doc.publicId) {
        const serialized = { ...doc, _id: String(doc._id) };
        await setCache(`user:auth:${doc.publicId}`, serialized, USER_AUTH_TTL_SECONDS);
        return serialized;
      }
      return null;
    } finally {
      userAuthInFlight.delete(key);
    }
  })();
  userAuthInFlight.set(key, promise);
  return promise;
}

function isBanCurrentlyActive(user) {
  const ban = user?.ban || {};
  return Boolean(ban.isBanned) && (!ban.until || new Date(ban.until) > new Date());
}

async function resolveSessionBinding(sessionId, userObjId, cachedSession, { trustLegacyTrue, touchLastActive }) {
  if (!sessionId) return { ok: false, reason: 'missing' };
  const sessionCacheKey = `session:valid:${sessionId}`;

  if (cachedSession === false) return { ok: false, reason: 'revoked' };
  if (cachedSession && typeof cachedSession === 'object' && cachedSession.userId) {
    return String(cachedSession.userId) === String(userObjId)
      ? { ok: true }
      : { ok: false, reason: 'mismatch' };
  }
  if (cachedSession === true && trustLegacyTrue) {
    return { ok: true };
  }

  const sessionDoc = await UserSession.findOne(buildIdFilter(sessionId))
    .select('publicId userId')
    .lean();

  if (!sessionDoc || String(sessionDoc.userId) !== String(userObjId)) {
    if (!sessionDoc) {
      await setCache(sessionCacheKey, false, SESSION_REVOKED_TTL_SECONDS);
    }
    return { ok: false, reason: 'revoked' };
  }

  const binding = { userId: String(sessionDoc.userId) };
  await Promise.all([
    setCache(sessionCacheKey, binding, SESSION_VALID_TTL_SECONDS),
    sessionDoc.publicId && sessionDoc.publicId !== sessionId
      ? setCache(`session:valid:${sessionDoc.publicId}`, binding, SESSION_VALID_TTL_SECONDS)
      : Promise.resolve(),
  ]).catch((cacheErr) => {
    process.stderr.write(`[requireAuth] session cache write failed: ${cacheErr.message}\n`);
  });

  if (touchLastActive) {
    UserSession.updateOne({ publicId: sessionDoc.publicId }, { $set: { lastActive: new Date() } }).catch((updErr) => {
      process.stderr.write(`[requireAuth] lastActive update failed: ${updErr.message}\n`);
    });
  }
  return { ok: true };
}

async function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED'));

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (!payload || (payload.type !== undefined && payload.type !== 'session')) {
      return next(AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED'));
    }

    const userId = payload.sub || payload.userId || null;
    if (!userId) return next(AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED'));

    const keys = payload.sessionId
      ? [`user:auth:${userId}`, `session:valid:${payload.sessionId}`]
      : [`user:auth:${userId}`];
    const cached = await getCacheMany(keys);
    let u = cached[0];
    const cachedSession = payload.sessionId ? cached[1] : null;

    if (!u) {
      u = await fetchUserAuthCoalesced(userId);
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

    if (isBanCurrentlyActive(u)) {
      const ban = u.ban || {};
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

    const check = await resolveSessionBinding(payload.sessionId, u._id, cachedSession, {
      trustLegacyTrue: true,
      touchLastActive: true,
    });
    if (!check.ok) {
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

async function requireStaff(req, res, next) {
  await requireAuth(req, res, (err) => {
    if (err) return next(err);
    if (!isStaffOrAdmin(req.user?.role)) {
      return next(AppError.forbidden('Forbidden', 'ERR_FORBIDDEN'));
    }
    next();
  });
}

async function requireAdmin(req, res, next) {
  await requireAuth(req, res, (err) => {
    if (err) return next(err);
    if (!isAdminRole(req.user?.role)) {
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
    if (!payload || (payload.type !== undefined && payload.type !== 'session') || !payload.sessionId) return null;
    const userId = payload.sub || payload.userId || null;
    if (!userId) return null;

    const [cachedUser, cachedSession] = await getCacheMany([
      `user:auth:${userId}`,
      `session:valid:${payload.sessionId}`,
    ]);
    let u = cachedUser;
    if (!u) {
      u = await fetchUserAuthCoalesced(userId);
    }
    if (!u || !u.publicId || isBanCurrentlyActive(u)) return null;

    const check = await resolveSessionBinding(payload.sessionId, u._id, cachedSession, {
      trustLegacyTrue: false,
      touchLastActive: false,
    });
    if (!check.ok) return null;
    return u.publicId;
  } catch {
    return null;
  }
}

module.exports = { requireAuth, requireStaff, requireAdmin, resolveOptionalUserId };
