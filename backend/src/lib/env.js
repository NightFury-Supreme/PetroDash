const net = require('net');

const TRUST_PROXY_PRESETS = new Set(['loopback', 'linklocal', 'uniquelocal']);
const PERMISSIVE_PROXY_VALUES = new Set(['true', 'yes', 'on', 'all', '*']);

function isValidTrustProxyEntry(entry) {
  if (!entry) return false;
  if (TRUST_PROXY_PRESETS.has(entry.toLowerCase())) return true;
  if (!entry.includes('/')) {
    return net.isIP(entry) !== 0;
  }
  const parts = entry.split('/');
  if (parts.length !== 2) return false;
  const [addr, prefixRaw] = parts;
  if (!/^\d+$/.test(prefixRaw)) return false;
  const ipVersion = net.isIP(addr);
  if (ipVersion === 0) return false;
  const prefix = Number(prefixRaw);
  return ipVersion === 4 ? prefix >= 0 && prefix <= 32 : prefix >= 0 && prefix <= 128;
}

function resolveTrustProxy(rawValue = process.env.TRUST_PROXY) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return 1;
  }
  if (typeof rawValue === 'boolean') {
    if (rawValue === true) {
      throw new Error('TRUST_PROXY cannot be true; specify a hop count, preset, or IP/CIDR list');
    }
    return false;
  }
  const raw = String(rawValue).trim();
  const lower = raw.toLowerCase();
  if (PERMISSIVE_PROXY_VALUES.has(lower)) {
    throw new Error('TRUST_PROXY cannot be permissive; specify a hop count, preset, or IP/CIDR list');
  }
  if (lower === 'false' || lower === 'off') {
    return false;
  }
  if (TRUST_PROXY_PRESETS.has(lower)) {
    return lower;
  }
  if (/^\d+$/.test(raw)) {
    const hops = Number(raw);
    if (!Number.isInteger(hops) || hops < 0 || hops > 10) {
      throw new Error('TRUST_PROXY hop count must be an integer between 0 and 10');
    }
    return hops === 0 ? false : hops;
  }
  const entries = raw.split(',').map((item) => item.trim()).filter(Boolean);
  if (entries.length === 0 || !entries.every(isValidTrustProxyEntry)) {
    throw new Error(`TRUST_PROXY contains an invalid entry (received: "${raw}")`);
  }
  return entries.map((item) => (TRUST_PROXY_PRESETS.has(item.toLowerCase()) ? item.toLowerCase() : item));
}

function normalizeUrl(value) {
  if (!value) return value;
  let str = String(value).trim();
  if (!/^https?:\/\//i.test(str)) {
    if (/^(localhost|127\.0\.0\.1)/i.test(str)) {
      str = `http://${str}`;
    } else {
      str = `https://${str}`;
    }
  }
  return str.replace(/\/+$/, '');
}

function validateUrl(name, value) {
  let parsed;
  try {
    parsed = new URL(String(value));
  } catch {
    throw new Error(`${name} must be a valid URL starting with http:// or https:// (received: "${value}")`);
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(`${name} must use http:// or https:// protocol (received: "${value}")`);
  }
}

function validatePositiveInteger(name, value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
}

function validateEnv() {
  const get = (key) => process.env[key];
  if (process.env.NODE_ENV === 'test') {
    return;
  }

  resolveTrustProxy(get('TRUST_PROXY'));

  const authAndCore = ['JWT_SECRET', 'PTERO_APP_API_KEY', 'PTERO_CLIENT_API_KEY'];
  const missingAuthAndCore = authAndCore.filter((k) => !get(k) || String(get(k)).trim() === '');
  if (missingAuthAndCore.length > 0) {
    throw new Error(`Missing required auth/core env vars: ${missingAuthAndCore.join(', ')}`);
  }

  if (String(get('JWT_SECRET')).trim().length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters long');
  }

  if (process.env.NODE_ENV === 'production') {
    const encKey = String(get('SETTINGS_ENCRYPTION_KEY') || '').trim();
    if (!encKey) {
      throw new Error('SETTINGS_ENCRYPTION_KEY is required in production');
    }
    if (!/^[0-9a-fA-F]{64}$/.test(encKey) && encKey.length < 32) {
      throw new Error('SETTINGS_ENCRYPTION_KEY must be a 64-character hex key or at least 32 characters long');
    }
  }

  const mongoUri = get('MONGODB_URI') || get('MONGO_URI');
  if (!mongoUri || String(mongoUri).trim() === '') {
    throw new Error('Missing database connection string: set MONGODB_URI (preferred) or MONGO_URI');
  }

  const runtime = ['PORT', 'FRONTEND_URL', 'PTERO_BASE_URL'];
  const missingRuntime = runtime.filter((k) => !get(k) || String(get(k)).trim() === '');
  if (missingRuntime.length > 0) {
    throw new Error(`Missing required runtime env vars: ${missingRuntime.join(', ')}`);
  }

  process.env.PTERO_BASE_URL = normalizeUrl(process.env.PTERO_BASE_URL);
  process.env.FRONTEND_URL = normalizeUrl(process.env.FRONTEND_URL);

  validateUrl('PTERO_BASE_URL', get('PTERO_BASE_URL'));
  validateUrl('FRONTEND_URL', get('FRONTEND_URL'));

  const trimmedAppKey = String(get('PTERO_APP_API_KEY')).trim();
  if (/\s/.test(trimmedAppKey) || !trimmedAppKey.startsWith('ptla_')) {
    throw new Error('PTERO_APP_API_KEY must be a Pterodactyl Application API key (ptla_...)');
  }
  process.env.PTERO_APP_API_KEY = trimmedAppKey;

  const trimmedClientKey = String(get('PTERO_CLIENT_API_KEY')).trim();
  if (/\s/.test(trimmedClientKey) || !trimmedClientKey.startsWith('ptlc_')) {
    throw new Error('PTERO_CLIENT_API_KEY must be a Pterodactyl Client API key (ptlc_...), not an Application API key');
  }
  process.env.PTERO_CLIENT_API_KEY = trimmedClientKey;

  validatePositiveInteger('PORT', get('PORT'));
}

module.exports = { validateEnv, normalizeUrl, resolveTrustProxy };
