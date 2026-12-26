const MAX_MEMORY_ENTRIES = 10000;
const ERROR_LOG_INTERVAL_MS = 10000;

const memoryCache = new Map();
const lastErrorLogAt = new Map();

function logRedisError(op, err) {
  const now = Date.now();
  const prev = lastErrorLogAt.get(op) || 0;
  if (now - prev >= ERROR_LOG_INTERVAL_MS) {
    lastErrorLogAt.set(op, now);
    const msg = err && err.message ? err.message : String(err);
    process.stderr.write(`[Redis] ${op} failed: ${msg}\n`);
  }
}

function sweepMemoryCache(now = Date.now()) {
  for (const [key, entry] of memoryCache.entries()) {
    if (entry.expiresAt && now > entry.expiresAt) {
      memoryCache.delete(key);
    }
  }
  while (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey === undefined) break;
    memoryCache.delete(oldestKey);
  }
}

const sweepTimer = setInterval(() => sweepMemoryCache(), 60000);
if (typeof sweepTimer.unref === 'function') sweepTimer.unref();

function readMemoryEntry(key) {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt && Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value;
}

function writeMemoryEntry(key, value, ttlMs) {
  sweepMemoryCache();
  memoryCache.delete(key);
  memoryCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function deleteMemoryEntry(key) {
  memoryCache.delete(key);
}

function deleteMemoryPattern(pattern) {
  const escaped = String(pattern).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  const matcher = new RegExp(`^${escaped}$`);
  for (const key of memoryCache.keys()) {
    if (matcher.test(key)) memoryCache.delete(key);
  }
}

module.exports = {
  logRedisError,
  readMemoryEntry,
  writeMemoryEntry,
  deleteMemoryEntry,
  deleteMemoryPattern,
};
