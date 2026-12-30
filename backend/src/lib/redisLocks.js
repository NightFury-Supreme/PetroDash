const crypto = require('crypto');
const { logRedisError, readMemoryEntry, writeMemoryEntry, deleteMemoryEntry } = require('./redisMemory');

const LUA_RELEASE_LOCK = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';
const LUA_RENEW_LOCK = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("pexpire", KEYS[1], ARGV[2]) else return 0 end';

async function acquireLock(key, ttlMs, { isConfigured, isReady, getClientFn, withTimeout }) {
  const token = crypto.randomUUID();
  if (!isConfigured()) {
    if (readMemoryEntry(`lock:${key}`)) return null;
    writeMemoryEntry(`lock:${key}`, token, ttlMs);
    return token;
  }
  if (!isReady()) {
    logRedisError('acquireLock', new Error('Redis unavailable'));
    return null;
  }
  try {
    const result = await withTimeout(getClientFn().set(`lock:${key}`, token, 'PX', ttlMs, 'NX'), 800);
    return result === 'OK' ? token : null;
  } catch (err) {
    logRedisError('acquireLock', err);
    return null;
  }
}

async function renewLock(key, token, ttlMs, { isConfigured, isReady, getClientFn, withTimeout }) {
  if (!token) return false;
  if (!isConfigured()) {
    if (readMemoryEntry(`lock:${key}`) === token) {
      writeMemoryEntry(`lock:${key}`, token, ttlMs);
      return true;
    }
    return false;
  }
  if (!isReady()) {
    logRedisError('renewLock', new Error('Redis unavailable'));
    return false;
  }
  try {
    const res = await withTimeout(getClientFn().eval(LUA_RENEW_LOCK, 1, `lock:${key}`, token, String(ttlMs)), 1500);
    return res === 1;
  } catch (err) {
    logRedisError('renewLock', err);
    return false;
  }
}

async function releaseLock(key, token, { isConfigured, isReady, getClientFn, withTimeout }) {
  if (!token) return false;
  if (!isConfigured()) {
    if (readMemoryEntry(`lock:${key}`) === token) {
      deleteMemoryEntry(`lock:${key}`);
      return true;
    }
    return false;
  }
  if (!isReady()) {
    logRedisError('releaseLock', new Error('Redis unavailable'));
    return false;
  }
  try {
    const res = await withTimeout(getClientFn().eval(LUA_RELEASE_LOCK, 1, `lock:${key}`, token), 1500);
    return res === 1;
  } catch (err) {
    logRedisError('releaseLock', err);
    return false;
  }
}

module.exports = {
  acquireLock,
  renewLock,
  releaseLock,
};
