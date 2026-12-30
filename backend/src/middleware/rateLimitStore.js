const RedisStore = require('rate-limit-redis').default;
const { withTimeout } = require('../lib/redis');
const AppError = require('../utils/AppError');

const MAX_MEMORY_RECORDS = 10000;
const MAX_EVICTION_SCAN = 128;
const MEMORY_CLEANUP_INTERVAL_MS = 30000;
const FULL_CAPACITY_SWEEP_COOLDOWN_MS = 1000;
const readyCallbacks = new Set();

function logRateLimitError(op, err) {
  process.stderr.write(`[RateLimit] ${op} failed: ${err && err.message ? err.message : err}\n`);
}

function onRedisReady(client, callback) {
  if (!client) return;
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
  if (client.status === 'ready') {
    callback();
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
    this.singleHitKeys = new Set();
    this.lastCleanupAt = 0;
    this.windowMs = 60 * 1000;
  }

  _purgeExpired(now) {
    this.lastCleanupAt = now;
    for (const [k, v] of this.memoryRecords.entries()) {
      if (v.resetTime.getTime() <= now) {
        this.memoryRecords.delete(k);
        this.singleHitKeys.delete(k);
      }
    }
  }

  _findEvictionCandidate(incomingKey) {
    for (const singleKey of this.singleHitKeys) {
      if (singleKey === incomingKey) continue;
      if (this.memoryRecords.has(singleKey)) return singleKey;
      this.singleHitKeys.delete(singleKey);
    }
    let victimKey = undefined;
    let victimHits = Infinity;
    let victimReset = Infinity;
    let scanned = 0;
    for (const [k, v] of this.memoryRecords.entries()) {
      if (k === incomingKey) continue;
      const resetMs = v.resetTime.getTime();
      if (v.totalHits < victimHits || (v.totalHits === victimHits && resetMs < victimReset)) {
        victimKey = k;
        victimHits = v.totalHits;
        victimReset = resetMs;
      }
      scanned += 1;
      if (scanned >= MAX_EVICTION_SCAN) break;
    }
    return victimKey;
  }

  _pruneMemoryRecords(now, incomingKey) {
    const isFull = this.memoryRecords.size > MAX_MEMORY_RECORDS;
    if (now - this.lastCleanupAt >= MEMORY_CLEANUP_INTERVAL_MS || (isFull && now - this.lastCleanupAt >= FULL_CAPACITY_SWEEP_COOLDOWN_MS)) {
      this._purgeExpired(now);
    }
    while (this.memoryRecords.size > MAX_MEMORY_RECORDS) {
      const victimKey = this._findEvictionCandidate(incomingKey);
      if (victimKey === undefined) break;
      this.memoryRecords.delete(victimKey);
      this.singleHitKeys.delete(victimKey);
    }
  }

  async init(options) {
    this.windowMs = options.windowMs || 60 * 1000;
    if (!this.redisClient) return;
    this.redisStore = new RedisStore({
      sendCommand: (...args) => withTimeout(this.redisClient.call(...args), 1500),
      prefix: this.prefix,
    });
    const initRedis = async () => {
      if (this.isInitialized) {
        readyCallbacks.delete(initRedis);
        return;
      }
      try {
        await this.redisStore.init(options);
        this.isInitialized = true;
        readyCallbacks.delete(initRedis);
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
        if (this.failClosed) {
          throw AppError.serviceUnavailable('Rate limiting service temporarily unavailable', 'ERR_SERVICE_UNAVAILABLE');
        }
      }
    } else if (this.failClosed && this.redisClient) {
      logRateLimitError('increment', new Error('Redis unavailable while failClosed=true'));
      throw AppError.serviceUnavailable('Rate limiting service temporarily unavailable', 'ERR_SERVICE_UNAVAILABLE');
    }
    const now = Date.now();
    let entry = this.memoryRecords.get(key);
    if (!entry || entry.resetTime.getTime() <= now) {
      this.memoryRecords.delete(key);
      this.singleHitKeys.delete(key);
      entry = { totalHits: 0, resetTime: new Date(now + this.windowMs) };
      this.memoryRecords.set(key, entry);
    }
    entry.totalHits += 1;
    if (entry.totalHits === 1) this.singleHitKeys.add(key);
    else this.singleHitKeys.delete(key);
    this._pruneMemoryRecords(now, key);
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
    if (entry && entry.totalHits > 0) {
      entry.totalHits -= 1;
      if (entry.totalHits === 1) this.singleHitKeys.add(key);
      else this.singleHitKeys.delete(key);
    }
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
    this.singleHitKeys.delete(key);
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
    this.singleHitKeys.clear();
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

module.exports = { ResilientRateLimitStore, MAX_MEMORY_RECORDS };
