const crypto = require('crypto');
const Redis = require('ioredis');
const {
  logRedisError,
  readMemoryEntry,
  writeMemoryEntry,
  deleteMemoryEntry,
  deleteMemoryPattern,
} = require('./redisMemory');
const pubSub = require('./redisPubSub');

const DELETE_CHUNK_SIZE = 500;
const LUA_RELEASE_LOCK = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';
const LUA_CONSUME_KEY = 'local v = redis.call("GET", KEYS[1]); if v then redis.call("DEL", KEYS[1]); end; return v;';

const inFlightPromises = new Map();
let client = null;

function isRedisConfigured() {
  return Boolean(process.env.REDIS_URL && String(process.env.REDIS_URL).trim() !== '');
}

function getClient() {
  if (client) return client;
  if (!isRedisConfigured()) return null;
  client = new Redis(process.env.REDIS_URL, {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 5000,
    retryStrategy() {
      return 5000;
    },
  });
  client.on('error', (err) => logRedisError('client', err));
  return client;
}

function isRedisReady() {
  const redis = getClient();
  return Boolean(redis && redis.status === 'ready');
}

async function withTimeout(promise, ms = 800) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Redis timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function getCache(key) {
  if (!isRedisConfigured()) return readMemoryEntry(key);
  if (!isRedisReady()) {
    logRedisError('get', new Error('Redis unavailable'));
    return null;
  }
  try {
    const raw = await withTimeout(getClient().get(key), 800);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    logRedisError('get', err);
    return null;
  }
}

async function getCacheMany(keys) {
  if (!keys || keys.length === 0) return [];
  if (!isRedisConfigured()) return keys.map((key) => readMemoryEntry(key));
  if (!isRedisReady()) {
    logRedisError('mget', new Error('Redis unavailable'));
    return keys.map(() => null);
  }
  try {
    const raws = await withTimeout(getClient().mget(...keys), 800);
    if (!raws) return keys.map(() => null);
    return raws.map((raw) => {
      if (!raw) return null;
      try {
        return JSON.parse(raw);
      } catch (parseErr) {
        logRedisError('mget.parse', parseErr);
        return null;
      }
    });
  } catch (err) {
    logRedisError('mget', err);
    return keys.map(() => null);
  }
}

async function setCache(key, value, ttlSeconds = 120) {
  if (!isRedisConfigured()) {
    writeMemoryEntry(key, value, ttlSeconds * 1000);
    return;
  }
  if (!isRedisReady()) {
    logRedisError('set', new Error('Redis unavailable'));
    return;
  }
  try {
    await withTimeout(getClient().set(key, JSON.stringify(value), 'EX', ttlSeconds), 800);
  } catch (err) {
    logRedisError('set', err);
  }
}

async function consumeCacheKey(key) {
  if (!isRedisConfigured()) {
    const value = readMemoryEntry(key);
    deleteMemoryEntry(key);
    return value;
  }
  if (!isRedisReady()) {
    logRedisError('consume', new Error('Redis unavailable'));
    return null;
  }
  try {
    const raw = await withTimeout(getClient().eval(LUA_CONSUME_KEY, 1, key), 1000);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    logRedisError('consume', err);
    return null;
  }
}

async function deleteCache(key) {
  if (!isRedisConfigured()) {
    deleteMemoryEntry(key);
    return;
  }
  if (!isRedisReady()) {
    logRedisError('del', new Error('Redis unavailable'));
    return;
  }
  try {
    await withTimeout(getClient().del(key), 800);
  } catch (err) {
    logRedisError('del', err);
  }
}

async function deleteCachePattern(pattern) {
  if (!isRedisConfigured()) {
    deleteMemoryPattern(pattern);
    return;
  }
  if (!isRedisReady()) {
    logRedisError('delPattern', new Error('Redis unavailable'));
    return;
  }
  const searchPattern = pattern.includes('*') ? pattern : `${pattern}*`;
  const redisClient = getClient();
  let stream = null;
  try {
    await withTimeout(
      new Promise((resolve, reject) => {
        stream = redisClient.scanStream({ match: searchPattern, count: 100 });
        const keys = [];
        stream.on('data', (chunk) => {
          if (chunk && chunk.length > 0) keys.push(...chunk);
        });
        stream.on('end', async () => {
          try {
            for (let i = 0; i < keys.length; i += DELETE_CHUNK_SIZE) {
              const batch = keys.slice(i, i + DELETE_CHUNK_SIZE);
              if (batch.length > 0) await redisClient.del(...batch);
            }
            resolve();
          } catch (err) {
            reject(err);
          }
        });
        stream.on('error', (err) => reject(err));
      }),
      2000
    );
  } catch (err) {
    if (stream && typeof stream.destroy === 'function') stream.destroy();
    logRedisError('delPattern', err);
  }
}

async function acquireLock(key, ttlMs = 15000) {
  const token = crypto.randomUUID();
  if (!isRedisConfigured()) {
    if (readMemoryEntry(`lock:${key}`)) return null;
    writeMemoryEntry(`lock:${key}`, token, ttlMs);
    return token;
  }
  if (!isRedisReady()) {
    logRedisError('acquireLock', new Error('Redis unavailable'));
    return null;
  }
  try {
    const result = await withTimeout(getClient().set(`lock:${key}`, token, 'PX', ttlMs, 'NX'), 800);
    return result === 'OK' ? token : null;
  } catch (err) {
    logRedisError('acquireLock', err);
    return null;
  }
}

async function releaseLock(key, token) {
  if (!token) return false;
  if (!isRedisConfigured()) {
    if (readMemoryEntry(`lock:${key}`) === token) {
      deleteMemoryEntry(`lock:${key}`);
      return true;
    }
    return false;
  }
  if (!isRedisReady()) {
    logRedisError('releaseLock', new Error('Redis unavailable'));
    return false;
  }
  try {
    const res = await withTimeout(getClient().eval(LUA_RELEASE_LOCK, 1, `lock:${key}`, token), 1500);
    return res === 1;
  } catch (err) {
    logRedisError('releaseLock', err);
    return false;
  }
}

async function getOrSetCache(key, fetcherFn, ttlSeconds = 120) {
  const cached = await getCache(key);
  if (cached !== null && cached !== undefined) return cached;
  if (inFlightPromises.has(key)) return inFlightPromises.get(key);
  const promise = (async () => {
    try {
      const data = await fetcherFn();
      if (data !== null && data !== undefined) {
        await setCache(key, data, ttlSeconds);
      }
      return data;
    } finally {
      inFlightPromises.delete(key);
    }
  })();
  inFlightPromises.set(key, promise);
  return promise;
}

const pubSubCtx = { isConfigured: isRedisConfigured, isReady: isRedisReady, getClientFn: getClient };

function publishEvent(channel, message) {
  return pubSub.publishEvent(channel, message, pubSubCtx);
}

function subscribeChannel(channel, callback) {
  return pubSub.subscribeChannel(channel, callback, pubSubCtx);
}

async function closeRedis() {
  await pubSub.closeSubscriber();
  if (client) {
    const c = client;
    client = null;
    await c.quit().catch((err) => logRedisError('client.quit', err));
  }
}

module.exports = {
  getClient,
  withTimeout,
  getCache,
  getCacheMany,
  setCache,
  consumeCacheKey,
  getOrSetCache,
  deleteCache,
  deleteCachePattern,
  acquireLock,
  releaseLock,
  publishEvent,
  subscribeLocalEvent: pubSub.subscribeLocalEvent,
  subscribeChannel,
  closeRedis,
};
