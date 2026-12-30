const {
  getClient,
  isRedisConfigured,
  isRedisReady,
  withTimeout,
} = require('../lib/redis');
const { logRedisError } = require('../lib/redisMemory');

const VERSION_PREFIX = 'cache:ver:';
const memoryVersions = new Map();

function normalizeNamespace(namespace) {
  return String(namespace || '').trim();
}

function versionKey(namespace) {
  return `${VERSION_PREFIX}${normalizeNamespace(namespace)}`;
}

async function getCacheVersion(namespace) {
  const ns = normalizeNamespace(namespace);
  if (!ns) return '0';
  if (!isRedisConfigured()) {
    return String(memoryVersions.get(ns) || 0);
  }
  if (!isRedisReady()) {
    return '0';
  }
  try {
    const val = await withTimeout(getClient().get(versionKey(ns)), 800);
    return val ? String(val) : '0';
  } catch (err) {
    logRedisError('version.get', err);
    return '0';
  }
}

async function getCacheVersions(namespaces = []) {
  const list = Array.isArray(namespaces) ? namespaces.map(normalizeNamespace) : [];
  if (list.length === 0) return [];
  if (!isRedisConfigured()) {
    return list.map((ns) => (ns ? String(memoryVersions.get(ns) || 0) : '0'));
  }
  if (!isRedisReady()) {
    return list.map(() => '0');
  }
  const keys = list.map((ns) => versionKey(ns || '_'));
  try {
    const values = await withTimeout(getClient().mget(...keys), 800);
    if (!Array.isArray(values)) return list.map(() => '0');
    return values.map((val, idx) => (list[idx] && val ? String(val) : '0'));
  } catch (err) {
    logRedisError('version.mget', err);
    return list.map(() => '0');
  }
}

async function bumpCacheVersion(namespace) {
  const ns = normalizeNamespace(namespace);
  if (!ns) return 0;
  if (!isRedisConfigured()) {
    const next = (memoryVersions.get(ns) || 0) + 1;
    memoryVersions.set(ns, next);
    return next;
  }
  if (!isRedisReady()) {
    logRedisError('version.bump', new Error('Redis unavailable'));
    return 0;
  }
  try {
    const next = await withTimeout(getClient().incr(versionKey(ns)), 800);
    return Number(next || 0);
  } catch (err) {
    logRedisError('version.bump', err);
    return 0;
  }
}

async function bumpCacheVersions(namespaces = []) {
  const unique = [...new Set((Array.isArray(namespaces) ? namespaces : []).map(normalizeNamespace).filter(Boolean))];
  if (unique.length === 0) return;
  if (!isRedisConfigured()) {
    for (const ns of unique) {
      memoryVersions.set(ns, (memoryVersions.get(ns) || 0) + 1);
    }
    return;
  }
  if (!isRedisReady()) {
    logRedisError('version.bumpMany', new Error('Redis unavailable'));
    return;
  }
  try {
    const pipe = getClient().pipeline();
    for (const ns of unique) {
      pipe.incr(versionKey(ns));
    }
    await withTimeout(pipe.exec(), 1000);
  } catch (err) {
    logRedisError('version.bumpMany', err);
  }
}

async function bumpActivityCacheVersions(userIds = []) {
  const namespaces = ['admin:logs'];
  for (const rawId of (Array.isArray(userIds) ? userIds : [userIds])) {
    const id = String(rawId || '').trim();
    if (!id) continue;
    namespaces.push(`user:activity:${id}`, `admin:users:activity:${id}`);
  }
  await bumpCacheVersions(namespaces);
}

module.exports = {
  getCacheVersion,
  getCacheVersions,
  bumpCacheVersion,
  bumpCacheVersions,
  bumpActivityCacheVersions,
};
