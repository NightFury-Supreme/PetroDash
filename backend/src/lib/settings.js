const Settings = require('../models/Settings');
const { getOrSetCache, deleteCache, publishEvent, subscribeChannel } = require('./redis');
const { decryptPathsOnObject, cloneValue, SECRET_SETTING_PATHS } = require('./crypto');

const SETTINGS_CACHE_KEY = 'global:settings';
const SETTINGS_INVALIDATE_CHANNEL = 'settings:invalidated';
const SETTINGS_MEMO_TTL_MS = 3000;

let memoDecrypted = null;
let memoDecryptedExpiresAt = 0;
let decryptedInFlight = null;
let memoPublic = null;
let memoPublicExpiresAt = 0;
let publicInFlight = null;
let memoGeneration = 0;
let settingsSubscribed = false;

function deepFreeze(value, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return value;
  if (value instanceof Date || Buffer.isBuffer(value) || value._bsontype === 'ObjectId' || value._bsontype === 'ObjectID') {
    return value;
  }
  seen.add(value);
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      deepFreeze(value[i], seen);
    }
    return Object.freeze(value);
  }
  if (value instanceof Map || value instanceof Set) {
    return value;
  }
  for (const key of Object.keys(value)) {
    deepFreeze(value[key], seen);
  }
  return Object.freeze(value);
}

function clearLocalMemo() {
  memoDecrypted = null;
  memoDecryptedExpiresAt = 0;
  decryptedInFlight = null;
  memoPublic = null;
  memoPublicExpiresAt = 0;
  publicInFlight = null;
  memoGeneration += 1;
}

function ensureSettingsSubscription() {
  if (settingsSubscribed) return;
  settingsSubscribed = true;
  subscribeChannel(SETTINGS_INVALIDATE_CHANNEL, () => {
    clearLocalMemo();
  }).catch((err) => {
    settingsSubscribed = false;
    process.stderr.write(`[Settings] subscribe failed: ${err?.message || err}\n`);
  });
}

function stripSecrets(obj) {
  const copy = cloneValue(obj);
  for (const dotPath of SECRET_SETTING_PATHS) {
    const keys = dotPath.split('.');
    let cur = copy;
    for (let i = 0; i < keys.length - 1; i += 1) {
      if (!cur || typeof cur !== 'object') {
        cur = null;
        break;
      }
      cur = cur[keys[i]];
    }
    const leaf = keys[keys.length - 1];
    if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, leaf)) {
      delete cur[leaf];
    }
  }
  if (Array.isArray(copy?.earn?.discordServers)) {
    copy.earn.discordServers = copy.earn.discordServers.map((srv) => {
      if (!srv || typeof srv !== 'object') return srv;
      const { botToken: _botToken, ...safeSrv } = srv;
      return safeSrv;
    });
  }
  return copy;
}

async function fetchRawSettings() {
  return getOrSetCache(
    SETTINGS_CACHE_KEY,
    async () => {
      const doc = await Settings.findOne({}).lean();
      return doc || {};
    },
    300
  );
}

async function getSettings() {
  ensureSettingsSubscription();
  const now = Date.now();
  if (memoDecrypted !== null && now < memoDecryptedExpiresAt) {
    return memoDecrypted;
  }
  if (decryptedInFlight) return decryptedInFlight;
  const gen = memoGeneration;
  const task = (async () => {
    const raw = await fetchRawSettings();
    if (!raw || typeof raw !== 'object') return deepFreeze({});
    const decrypted = deepFreeze(decryptPathsOnObject(raw));
    if (gen === memoGeneration) {
      memoDecrypted = decrypted;
      memoDecryptedExpiresAt = Date.now() + SETTINGS_MEMO_TTL_MS;
    }
    return decrypted;
  })().finally(() => {
    if (decryptedInFlight === task) decryptedInFlight = null;
  });
  decryptedInFlight = task;
  return task;
}

async function getPublicSettings() {
  ensureSettingsSubscription();
  const now = Date.now();
  if (memoPublic !== null && now < memoPublicExpiresAt) {
    return memoPublic;
  }
  if (publicInFlight) return publicInFlight;
  const gen = memoGeneration;
  const task = (async () => {
    const raw = await fetchRawSettings();
    if (!raw || typeof raw !== 'object') return deepFreeze({});
    const sanitized = deepFreeze(stripSecrets(raw));
    if (gen === memoGeneration) {
      memoPublic = sanitized;
      memoPublicExpiresAt = Date.now() + SETTINGS_MEMO_TTL_MS;
    }
    return sanitized;
  })().finally(() => {
    if (publicInFlight === task) publicInFlight = null;
  });
  publicInFlight = task;
  return task;
}

async function clearSettingsCache() {
  clearLocalMemo();
  await deleteCache(SETTINGS_CACHE_KEY);
  await publishEvent(SETTINGS_INVALIDATE_CHANNEL, String(Date.now()));
}

module.exports = { getSettings, getPublicSettings, clearSettingsCache };
