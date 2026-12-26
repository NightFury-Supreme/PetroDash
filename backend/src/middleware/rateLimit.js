const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = require('express-rate-limit');
const RedisStore = require('rate-limit-redis').default;
const { getClient, withTimeout } = require('../lib/redis');
const AppError = require('../utils/AppError');

const readyCallbacks = new Set();

function logRateLimitError(op, err) {
  process.stderr.write(`[RateLimit] ${op} failed: ${err && err.message ? err.message : err}\n`);
}

function onRedisReady(client, callback) {
  if (!client) return;
  if (client.status === 'ready') {
    callback();
    return;
  }
  readyCallbacks.add(callback);
  if (!client._hasRateLimitReadyHook) {
    client._hasRateLimitReadyHook = true;
    client.on('ready', () => {
      for (const cb of readyCallbacks) {
        try {
          cb();
        } catch (cbErr) {
          logRateLimitError('readyCallback', cbErr);
        }
      }
    });
  }
}

class ResilientRateLimitStore {
  constructor(options = {}) {
    this.prefix = options.prefix || 'rl:';
    this.redisClient = options.redisClient;
    this.failClosed = Boolean(options.failClosed);
    this.redisStore = null;
    this.isInitialized = false;
    this.memoryRecords = new Map();
    this.windowMs = 60 * 1000;
  }

  async init(options) {
    this.windowMs = options.windowMs || 60 * 1000;
    if (!this.redisClient) return;
    this.redisStore = new RedisStore({
      sendCommand: (...args) => withTimeout(this.redisClient.call(...args), 1500),
      prefix: this.prefix,
    });
    const initRedis = async () => {
      try {
        await this.redisStore.init(options);
        this.isInitialized = true;
      } catch (initErr) {
        this.isInitialized = false;
        logRateLimitError('init', initErr);
      }
    };
    onRedisReady(this.redisClient, initRedis);
  }

  async increment(key) {
    if (this.redisStore && this.isInitialized && this.redisClient?.status === 'ready') {
      try {
        return await this.redisStore.increment(key);
      } catch (incrErr) {
        logRateLimitError('increment', incrErr);
        if (this.failClosed) throw incrErr;
      }
    }
    const now = Date.now();
    let entry = this.memoryRecords.get(key);
    if (!entry || entry.resetTime.getTime() <= now) {
      entry = { totalHits: 0, resetTime: new Date(now + this.windowMs) };
      this.memoryRecords.set(key, entry);
    }
    entry.totalHits += 1;
    if (this.memoryRecords.size > 10000) {
      for (const [k, v] of this.memoryRecords.entries()) {
        if (v.resetTime.getTime() <= now) this.memoryRecords.delete(k);
      }
    }
    return { totalHits: entry.totalHits, resetTime: entry.resetTime };
  }

  async decrement(key) {
    if (this.redisStore && this.isInitialized && this.redisClient?.status === 'ready') {
      try {
        return await this.redisStore.decrement(key);
      } catch (decrErr) {
        logRateLimitError('decrement', decrErr);
      }
    }
    const entry = this.memoryRecords.get(key);
    if (entry && entry.totalHits > 0) entry.totalHits -= 1;
  }

  async resetKey(key) {
    if (this.redisStore && this.isInitialized && this.redisClient?.status === 'ready') {
      try {
        await this.redisStore.resetKey(key);
      } catch (resetKeyErr) {
        logRateLimitError('resetKey', resetKeyErr);
      }
    }
    this.memoryRecords.delete(key);
  }

  async resetAll() {
    if (this.redisStore && this.isInitialized && this.redisClient?.status === 'ready') {
      try {
        await this.redisStore.resetAll();
      } catch (resetAllErr) {
        logRateLimitError('resetAll', resetAllErr);
      }
    }
    this.memoryRecords.clear();
  }

  async get(key) {
    if (this.redisStore && this.isInitialized && this.redisClient?.status === 'ready') {
      try {
        return await this.redisStore.get(key);
      } catch (getErr) {
        logRateLimitError('get', getErr);
      }
    }
    const entry = this.memoryRecords.get(key);
    if (!entry || entry.resetTime.getTime() <= Date.now()) return undefined;
    return { totalHits: entry.totalHits, resetTime: entry.resetTime };
  }
}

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
const loginRateLimit = createSecureRateLimiter(10, 15 * 60 * 1000, { prefix: 'rl:sec:login:' });
const registrationRateLimit = createSecureRateLimiter(3, 60 * 60 * 1000, { prefix: 'rl:sec:register:', skipSuccessfulRequests: false });
const resendRateLimit = createSecureRateLimiter(3, 60 * 60 * 1000, { prefix: 'rl:sec:resend:', skipSuccessfulRequests: false });

module.exports = {
  buildRateLimitOptions,
  createRateLimiter,
  createSecureRateLimiter,
  verificationRateLimit,
  passwordResetRateLimit,
  loginRateLimit,
  registrationRateLimit,
  resendRateLimit,
};
