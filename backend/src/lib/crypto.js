const crypto = require('crypto');

const PREFIX = 'enc:v1:';
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const MAX_DERIVED_KEYS = 8;
const derivedKeyCache = new Map();
let warnedJwtFallback = false;

const SECRET_SETTING_PATHS = [
  'earn.linkvertise.antiBypassToken',
  'earn.discord.botToken',
  'auth.discord.clientSecret',
  'auth.discord.botToken',
  'auth.google.clientSecret',
  'payments.paypal.clientSecret',
  'payments.razorpay.keySecret',
  'payments.razorpay.webhookSecret',
  'payments.smtp.pass',
];

function getCachedDerivedKey(cacheKey, compute) {
  const cached = derivedKeyCache.get(cacheKey);
  if (cached) return cached;
  const key = compute();
  if (derivedKeyCache.size >= MAX_DERIVED_KEYS) {
    const oldestKey = derivedKeyCache.keys().next().value;
    if (oldestKey !== undefined) derivedKeyCache.delete(oldestKey);
  }
  derivedKeyCache.set(cacheKey, key);
  return key;
}

function deriveKey() {
  const dedicated = process.env.SETTINGS_ENCRYPTION_KEY;
  if (dedicated && String(dedicated).trim() !== '') {
    const trimmed = String(dedicated).trim();
    if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      return getCachedDerivedKey(`hex:${trimmed}`, () => Buffer.from(trimmed, 'hex'));
    }
    return getCachedDerivedKey(`hkdf:${trimmed}`, () =>
      Buffer.from(crypto.hkdfSync('sha256', Buffer.from(trimmed, 'utf8'), 'petrodash:settings:v1', 'aes-256-gcm', 32))
    );
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SETTINGS_ENCRYPTION_KEY is required in production to encrypt or decrypt secrets');
  }
  const jwtSecret = process.env.JWT_SECRET;
  if (jwtSecret && String(jwtSecret).trim() !== '') {
    const secretStr = String(jwtSecret);
    if (!warnedJwtFallback) {
      warnedJwtFallback = true;
      process.stderr.write('[Crypto] WARNING: SETTINGS_ENCRYPTION_KEY is not set; falling back to JWT_SECRET in non-production mode\n');
    }
    return getCachedDerivedKey(`jwt:${secretStr}`, () =>
      Buffer.from(crypto.hkdfSync('sha256', Buffer.from(secretStr, 'utf8'), 'petrodash:settings:v1', 'aes-256-gcm', 32))
    );
  }
  throw new Error('SETTINGS_ENCRYPTION_KEY or JWT_SECRET is required to encrypt or decrypt secrets');
}

function isEncryptedSecret(value) {
  return typeof value === 'string' && value.startsWith(PREFIX);
}

function encryptSecret(plaintext) {
  if (plaintext === null || plaintext === undefined || plaintext === '') return plaintext;
  const str = String(plaintext);
  if (isEncryptedSecret(str)) return str;
  const key = deriveKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

function decryptSecret(value) {
  if (value === null || value === undefined || value === '') return value;
  const str = String(value);
  if (!isEncryptedSecret(str)) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Unencrypted secret value is not allowed in production');
    }
    return str;
  }
  const parts = str.slice(PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted secret value');
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = deriveKey();
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const ciphertext = Buffer.from(dataB64, 'base64');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

function getNestedValue(obj, dotPath) {
  const keys = dotPath.split('.');
  let cur = obj;
  for (const k of keys) {
    if (!cur || typeof cur !== 'object') return undefined;
    cur = cur[k];
  }
  return cur;
}

function setNestedValue(obj, dotPath, value) {
  const keys = dotPath.split('.');
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i += 1) {
    const k = keys[i];
    if (!cur[k] || typeof cur[k] !== 'object') return;
    cur = cur[k];
  }
  const leaf = keys[keys.length - 1];
  if (Object.prototype.hasOwnProperty.call(cur, leaf)) {
    cur[leaf] = value;
  }
}

function cloneValue(value, seen = new WeakMap()) {
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return seen.get(value);
  if (value instanceof Date) return new Date(value.getTime());
  if (Buffer.isBuffer(value)) return Buffer.from(value);
  if (value._bsontype === 'ObjectId' || value._bsontype === 'ObjectID') {
    return typeof value.toHexString === 'function' ? new value.constructor(value.toHexString()) : value;
  }
  if (value instanceof RegExp) return new RegExp(value.source, value.flags);
  if (Array.isArray(value)) {
    const arr = [];
    seen.set(value, arr);
    for (let i = 0; i < value.length; i += 1) {
      arr.push(cloneValue(value[i], seen));
    }
    return arr;
  }
  if (value instanceof Map) {
    const map = new Map();
    seen.set(value, map);
    for (const [k, v] of value.entries()) {
      map.set(k, cloneValue(v, seen));
    }
    return map;
  }
  if (value instanceof Set) {
    const set = new Set();
    seen.set(value, set);
    for (const v of value.values()) {
      set.add(cloneValue(v, seen));
    }
    return set;
  }
  const out = {};
  seen.set(value, out);
  for (const key of Object.keys(value)) {
    out[key] = cloneValue(value[key], seen);
  }
  return out;
}

function clonePlain(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  return cloneValue(obj);
}

function transformDiscordServers(obj, fn) {
  const list = obj?.earn?.discordServers;
  if (!Array.isArray(list)) return;
  for (const srv of list) {
    if (srv && typeof srv === 'object' && typeof srv.botToken === 'string' && srv.botToken !== '') {
      srv.botToken = fn(srv.botToken);
    }
  }
}

function encryptPathsOnObject(obj, paths = SECRET_SETTING_PATHS) {
  const copy = clonePlain(obj);
  for (const p of paths) {
    const val = getNestedValue(copy, p);
    if (typeof val === 'string' && val !== '' && !isEncryptedSecret(val)) {
      setNestedValue(copy, p, encryptSecret(val));
    }
  }
  transformDiscordServers(copy, (val) => (!isEncryptedSecret(val) ? encryptSecret(val) : val));
  return copy;
}

function decryptPathsOnObject(obj, paths = SECRET_SETTING_PATHS) {
  const copy = clonePlain(obj);
  for (const p of paths) {
    const val = getNestedValue(copy, p);
    if (typeof val === 'string' && isEncryptedSecret(val)) {
      setNestedValue(copy, p, decryptSecret(val));
    }
  }
  transformDiscordServers(copy, (val) => (isEncryptedSecret(val) ? decryptSecret(val) : val));
  return copy;
}

function encryptDiscordServerEntry(srv) {
  if (srv && typeof srv === 'object' && typeof srv.botToken === 'string' && srv.botToken !== '' && !isEncryptedSecret(srv.botToken)) {
    srv.botToken = encryptSecret(srv.botToken);
  }
}

function encryptDiscordServersField(value) {
  if (!value) return;
  if (Array.isArray(value)) {
    for (const srv of value) encryptDiscordServerEntry(srv);
    return;
  }
  if (typeof value === 'object') {
    if (Array.isArray(value.$each)) {
      for (const srv of value.$each) encryptDiscordServerEntry(srv);
    } else {
      encryptDiscordServerEntry(value);
    }
  }
}

const DISCORD_SERVER_BOT_TOKEN_KEY_RE = /^earn\.discordServers\.(?:\d+|\$|\$\[[^\]]*\])\.botToken$/;
const DISCORD_SERVER_ITEM_KEY_RE = /^earn\.discordServers\.(?:\d+|\$|\$\[[^\]]*\])$/;

function encryptOperatorSecrets(container) {
  if (!container || typeof container !== 'object') return;
  transformDiscordServers(container, (val) => (!isEncryptedSecret(val) ? encryptSecret(val) : val));
  encryptDiscordServersField(container['earn.discordServers']);
  for (const [key, val] of Object.entries(container)) {
    if (DISCORD_SERVER_BOT_TOKEN_KEY_RE.test(key) && typeof val === 'string' && val !== '' && !isEncryptedSecret(val)) {
      container[key] = encryptSecret(val);
    } else if (DISCORD_SERVER_ITEM_KEY_RE.test(key)) {
      encryptDiscordServerEntry(val);
    }
  }
}

function encryptUpdatePayload(update, paths = SECRET_SETTING_PATHS) {
  if (!update || typeof update !== 'object') return update;
  for (const p of paths) {
    if (typeof update[p] === 'string' && update[p] !== '' && !isEncryptedSecret(update[p])) {
      update[p] = encryptSecret(update[p]);
    }
    if (update.$set && typeof update.$set === 'object') {
      if (typeof update.$set[p] === 'string' && update.$set[p] !== '' && !isEncryptedSecret(update.$set[p])) {
        update.$set[p] = encryptSecret(update.$set[p]);
      }
      const nestedVal = getNestedValue(update.$set, p);
      if (typeof nestedVal === 'string' && nestedVal !== '' && !isEncryptedSecret(nestedVal)) {
        setNestedValue(update.$set, p, encryptSecret(nestedVal));
      }
    }
  }
  encryptOperatorSecrets(update);
  encryptOperatorSecrets(update.$set);
  encryptOperatorSecrets(update.$push);
  encryptOperatorSecrets(update.$addToSet);
  return update;
}

module.exports = {
  SECRET_SETTING_PATHS,
  cloneValue,
  isEncryptedSecret,
  encryptSecret,
  decryptSecret,
  encryptPathsOnObject,
  decryptPathsOnObject,
  encryptUpdatePayload,
};
