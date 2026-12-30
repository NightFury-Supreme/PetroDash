const fs = require('fs');
const path = require('path');
const { getCache, setCache, acquireLock, releaseLock } = require('../lib/redis');

const AVATAR_DIR = path.resolve(__dirname, '../../cdn/avatars');
const SUCCESS_COOLDOWN_MS = 5 * 60 * 1000;
const FAILURE_COOLDOWN_MS = 2 * 60 * 1000;
const FILE_EXISTS_TTL_MS = 5 * 60 * 1000;
const FILE_MISSING_TTL_MS = 30 * 1000;
const MAX_COOLDOWN_ENTRIES = 10000;
const MAX_FILE_CACHE_ENTRIES = 10000;

const syncCooldowns = new Map();
const syncInFlight = new Map();
const fileExistsCache = new Map();
const fileProbesInFlight = new Map();

function pruneBoundedMap(map, maxEntries, now) {
  if (map.size < maxEntries) return;
  for (const [k, entry] of map.entries()) {
    const exp = typeof entry === 'number' ? entry : entry.expiresAt;
    if (now >= exp) map.delete(k);
  }
  while (map.size >= maxEntries) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

function markAvatarFileExists(filename, exists) {
  if (!filename || filename === '.' || filename === '..') return;
  const now = Date.now();
  pruneBoundedMap(fileExistsCache, MAX_FILE_CACHE_ENTRIES, now);
  fileExistsCache.delete(filename);
  fileExistsCache.set(filename, {
    exists: Boolean(exists),
    expiresAt: now + (exists ? FILE_EXISTS_TTL_MS : FILE_MISSING_TTL_MS),
  });
}

function readCachedAvatarExists(filename) {
  const entry = fileExistsCache.get(filename);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    fileExistsCache.delete(filename);
    return null;
  }
  return entry.exists;
}

function probeAvatarFileAsync(filename) {
  if (fileProbesInFlight.has(filename)) return;
  const filePath = path.join(AVATAR_DIR, filename);
  const p = fs.promises.access(filePath)
    .then(() => {
      markAvatarFileExists(filename, true);
    })
    .catch(() => {
      markAvatarFileExists(filename, false);
    })
    .finally(() => {
      fileProbesInFlight.delete(filename);
    });
  fileProbesInFlight.set(filename, p);
}

async function warmAvatarFileCache() {
  try {
    const files = await fs.promises.readdir(AVATAR_DIR);
    for (const file of files) {
      if (file && !file.endsWith('.tmp')) {
        markAvatarFileExists(file, true);
      }
    }
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      process.stderr.write(`[avatarSync] warmAvatarFileCache failed: ${err?.message || err}\n`);
    }
  }
}

function extractAvatarFilename(profilePicture) {
  if (!profilePicture || typeof profilePicture !== 'string') return null;
  const trimmed = profilePicture.trim();
  if (!trimmed.startsWith('/cdn/avatars/') || trimmed.includes('..')) return null;
  const filename = path.basename(trimmed);
  if (!filename || filename === '.' || filename === '..') return null;
  return filename;
}

function resolveAvatar(user) {
  const profilePicture = typeof user === 'string' ? user : user?.profilePicture;
  if (profilePicture && typeof profilePicture === 'string' && profilePicture.trim()) {
    const trimmed = profilePicture.trim();
    const filename = extractAvatarFilename(trimmed);
    if (filename) {
      const cached = readCachedAvatarExists(filename);
      if (cached === true) return `/cdn/avatars/${filename}`;
      if (cached === false) return '/cdn/avatars/default.webp';
      probeAvatarFileAsync(filename);
      return `/cdn/avatars/${filename}`;
    }
    if (trimmed.startsWith('https://')) {
      return trimmed;
    }
  }
  return '/cdn/avatars/default.webp';
}

function getCurrentAvatarPath(user) {
  const profilePicture = typeof user === 'string' ? user : user?.profilePicture;
  const filename = extractAvatarFilename(profilePicture);
  if (filename) {
    const cached = readCachedAvatarExists(filename);
    if (cached === true) return { path: `/cdn/avatars/${filename}`, needsSync: false };
    if (cached === null) {
      probeAvatarFileAsync(filename);
      return { path: `/cdn/avatars/${filename}`, needsSync: true };
    }
  }
  return { path: '/cdn/avatars/default.webp', needsSync: true };
}

function setMemoryCooldown(userId, ttlMs) {
  const now = Date.now();
  pruneBoundedMap(syncCooldowns, MAX_COOLDOWN_ENTRIES, now);
  syncCooldowns.delete(userId);
  syncCooldowns.set(userId, now + ttlMs);
}

function scheduleAvatarSync(user, syncFn) {
  const userId = user?.publicId ? String(user.publicId) : '';
  if (!userId || typeof syncFn !== 'function') return false;

  const now = Date.now();
  const localUntil = syncCooldowns.get(userId) || 0;
  if (now < localUntil || syncInFlight.has(userId)) {
    return false;
  }

  const snapshot = {
    _id: user._id,
    publicId: user.publicId,
    email: user.email,
    profilePicture: user.profilePicture,
    oauthProviders: user.oauthProviders,
  };

  setMemoryCooldown(userId, FAILURE_COOLDOWN_MS);
  const task = (async () => {
    const lockKey = `avatar:sync:${userId}`;
    const cdKey = `avatar:sync:cd:${userId}`;
    let lockToken = null;
    try {
      lockToken = await acquireLock(lockKey, FAILURE_COOLDOWN_MS);
      if (!lockToken) return;
      const remoteCooldown = await getCache(cdKey);
      if (remoteCooldown) return;
      const savedPath = await syncFn(snapshot);
      if (savedPath && savedPath !== '/cdn/avatars/default.webp') {
        setMemoryCooldown(userId, SUCCESS_COOLDOWN_MS);
        await setCache(cdKey, 'ok', Math.ceil(SUCCESS_COOLDOWN_MS / 1000));
      } else {
        setMemoryCooldown(userId, FAILURE_COOLDOWN_MS);
        await setCache(cdKey, 'fail', Math.ceil(FAILURE_COOLDOWN_MS / 1000));
      }
    } catch (err) {
      setMemoryCooldown(userId, FAILURE_COOLDOWN_MS);
      await setCache(cdKey, 'fail', Math.ceil(FAILURE_COOLDOWN_MS / 1000)).catch((cacheErr) => {
        process.stderr.write(`[avatarSync] cooldown write failed: ${cacheErr?.message || cacheErr}\n`);
      });
      process.stderr.write(`[avatarSync] background sync failed for ${userId}: ${err?.message || err}\n`);
    } finally {
      if (lockToken) await releaseLock(lockKey, lockToken);
      syncInFlight.delete(userId);
    }
  })();
  syncInFlight.set(userId, task);
  return true;
}

module.exports = {
  resolveAvatar,
  getCurrentAvatarPath,
  scheduleAvatarSync,
  markAvatarFileExists,
  warmAvatarFileCache,
};
