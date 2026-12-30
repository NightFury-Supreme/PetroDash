const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = require('express-rate-limit');
const { getClient } = require('../lib/redis');
const { isWebhookRequest } = require('./security');
const { ResilientRateLimitStore } = require('./rateLimitStore');
const AppError = require('../utils/AppError');

function buildRateLimitHandler(windowMs) {
  return (req, res, next) => {
    let retryAfter = Math.ceil(windowMs / 1000);
    if (req.rateLimit && req.rateLimit.resetTime) {
      const resetMs = req.rateLimit.resetTime.getTime() - Date.now();
      retryAfter = Math.max(1, Math.ceil(resetMs / 1000));
    }
    res.set('Retry-After', retryAfter.toString());
    return next(AppError.tooManyRequests('Too many requests, please try again later.', 'ERR_RATE_LIMIT', { retryAfter }));
  };
}

function normalizedIpKey(req) {
  const rawIp = req.ip || '127.0.0.1';
  return typeof ipKeyGenerator === 'function' ? ipKeyGenerator(rawIp) : rawIp;
}

function apiKeyGenerator(req) {
  const header = req.headers?.authorization || '';
  if (typeof header === 'string' && header.startsWith('Bearer ') && process.env.JWT_SECRET) {
    const token = header.slice(7).trim();
    if (token) {
      try {
        const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
        const userId = payload?.sub || payload?.userId;
        if (
          payload
          && (payload.type === undefined || payload.type === 'session')
          && typeof userId === 'string'
          && /^[a-zA-Z0-9_-]{4,64}$/.test(userId)
        ) {
          return `user:${userId}`;
        }
      } catch (_jwtErr) {
        return normalizedIpKey(req);
      }
    }
  }
  return normalizedIpKey(req);
}

function shouldSkipGlobalApiLimiter(req) {
  if (isWebhookRequest(req)) return true;
  const pathOnly = String(req.originalUrl || req.url || '')
    .split('?')[0]
    .replace(/\/+$/, '')
    .toLowerCase();
  return pathOnly === '/api/health';
}

function loginKeyGenerator(req) {
  const ip = normalizedIpKey(req);
  const rawAccount = typeof req.body?.emailOrUsername === 'string'
    ? req.body.emailOrUsername.trim().toLowerCase()
    : '';
  if (!rawAccount) return ip;
  const accountHash = crypto.createHash('sha256').update(rawAccount).digest('hex').slice(0, 16);
  return `${ip}:${accountHash}`;
}

function buildRateLimitOptions(max, windowMs, options = {}) {
  const { prefix, failClosed, ...restOptions } = options;
  const redisClient = getClient();
  const deterministicPrefix = prefix || `rl:${windowMs}:${max}:`;
  const store = new ResilientRateLimitStore({
    redisClient,
    prefix: deterministicPrefix,
    failClosed: Boolean(failClosed),
  });
  return {
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    store,
    passOnStoreError: !failClosed,
    keyGenerator: normalizedIpKey,
    message: { error: 'Too many requests, please try again later.' },
    handler: buildRateLimitHandler(windowMs),
    ...restOptions,
  };
}

function createRateLimiter(max, windowMs, options = {}) {
  return rateLimit(buildRateLimitOptions(max, windowMs, options));
}

function createSecureRateLimiter(max, windowMs, options = {}) {
  const { prefix, failClosed = true, ...restOptions } = options;
  const redisClient = getClient();
  const deterministicPrefix = prefix || `rl_sec:${windowMs}:${max}:`;
  const store = new ResilientRateLimitStore({
    redisClient,
    prefix: deterministicPrefix,
    failClosed,
  });
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    store,
    passOnStoreError: !failClosed,
    skipSuccessfulRequests: true,
    skipFailedRequests: false,
    keyGenerator: normalizedIpKey,
    message: {
      error: 'Too many requests, please try again later.',
      retryAfter: Math.ceil(windowMs / 1000),
    },
    handler: buildRateLimitHandler(windowMs),
    ...restOptions,
  });
}

const verificationRateLimit = createSecureRateLimiter(5, 15 * 60 * 1000, { prefix: 'rl:sec:verify:', skipSuccessfulRequests: false });
const passwordResetRateLimit = createSecureRateLimiter(3, 60 * 60 * 1000, { prefix: 'rl:sec:reset:', skipSuccessfulRequests: false });
const loginIpRateLimit = createSecureRateLimiter(50, 15 * 60 * 1000, {
  prefix: 'rl:sec:login_ip:',
});
const loginRateLimit = createSecureRateLimiter(10, 15 * 60 * 1000, {
  prefix: 'rl:sec:login:',
  keyGenerator: loginKeyGenerator,
});
const registrationRateLimit = createSecureRateLimiter(3, 60 * 60 * 1000, { prefix: 'rl:sec:register:', skipSuccessfulRequests: false });
const resendRateLimit = createSecureRateLimiter(3, 60 * 60 * 1000, { prefix: 'rl:sec:resend:', skipSuccessfulRequests: false });

module.exports = {
  buildRateLimitOptions,
  createRateLimiter,
  createSecureRateLimiter,
  apiKeyGenerator,
  shouldSkipGlobalApiLimiter,
  verificationRateLimit,
  passwordResetRateLimit,
  loginIpRateLimit,
  loginRateLimit,
  registrationRateLimit,
  resendRateLimit,
};
