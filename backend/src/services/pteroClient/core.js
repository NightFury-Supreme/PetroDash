const AppError = require('../../utils/AppError');
const {
  getPanelBaseUrl,
  createPanelAxios,
  createPanelExecutor,
  parsePositiveNumberEnv,
} = require('../pterodactylHttp');
const { isPrivateOrReservedIp, normalizeIpv4FromHost, assertSafeExternalUrl } = require('../../lib/ssrfGuard');

const POWER_SIGNALS = ['start', 'stop', 'restart', 'kill'];
const MAX_COMMAND_LENGTH = 500;
const MAX_FILE_PATH_LENGTH = 512;
const MAX_FILE_CONTENT_BYTES = 900000;
const IDENTIFIER_PATTERN = /^[a-zA-Z0-9-]{6,64}$/;
const UUID_PATTERN = /^[a-fA-F0-9-]{8,64}$/;
const RESOURCE_ID_PATTERN = /^[a-zA-Z0-9_-]{4,64}$/;

function getClientApiKey() {
  return (process.env.PTERO_CLIENT_API_KEY || '').trim();
}

function isClientApiConfigured() {
  return Boolean(getPanelBaseUrl() && getClientApiKey());
}

function getClientApiStatus() {
  return { configured: isClientApiConfigured() };
}

function assertClientApiConfigured() {
  if (!isClientApiConfigured()) {
    throw AppError.serviceUnavailable(
      'Pterodactyl client API key is not configured',
      'ERR_CLIENT_API_NOT_CONFIGURED'
    );
  }
}

function assertValidIdentifier(identifier) {
  const clean = typeof identifier === 'string' ? identifier.trim() : '';
  if (!IDENTIFIER_PATTERN.test(clean)) {
    throw AppError.badRequest('Invalid server identifier', 'ERR_INVALID_SERVER_IDENTIFIER');
  }
  return clean;
}

function assertValidSignal(signal) {
  if (typeof signal !== 'string' || !POWER_SIGNALS.includes(signal)) {
    throw AppError.badRequest('Invalid power signal', 'ERR_INVALID_POWER_SIGNAL');
  }
  return signal;
}

function assertValidCommand(command) {
  const clean = typeof command === 'string' ? command.trim() : '';
  if (!clean || clean.length > MAX_COMMAND_LENGTH || /[\r\n\0]/.test(clean)) {
    throw AppError.badRequest('Invalid server command', 'ERR_INVALID_COMMAND');
  }
  return clean;
}

function assertSafePath(rawPath, { defaultRoot = false } = {}) {
  const value = rawPath === undefined || rawPath === null || rawPath === '' ? (defaultRoot ? '/' : '') : String(rawPath);
  if (!value || value.length > MAX_FILE_PATH_LENGTH || /[\r\n\0]/.test(value)) {
    throw AppError.badRequest('Invalid file path', 'ERR_INVALID_FILE_PATH');
  }
  const normalized = value.replace(/\\/g, '/');
  const segments = normalized.split('/');
  if (segments.some((seg) => seg === '..')) {
    throw AppError.badRequest('Invalid file path', 'ERR_INVALID_FILE_PATH');
  }
  const withSlash = normalized.startsWith('/') ? normalized : `/${normalized}`;
  const collapsed = withSlash.replace(/\/+/g, '/');
  return collapsed.length > 1 ? collapsed.replace(/\/$/, '') : '/';
}

function assertSafeRelativeName(name) {
  const clean = typeof name === 'string' ? name.trim() : '';
  if (!clean || clean.length > 255 || /[\r\n\0\\]/.test(clean)) {
    throw AppError.badRequest('Invalid file name', 'ERR_INVALID_FILE_NAME');
  }
  const segments = clean.split('/');
  if (segments.some((seg) => seg === '..' || seg === '.')) {
    throw AppError.badRequest('Invalid file name', 'ERR_INVALID_FILE_NAME');
  }
  return clean;
}

function assertSafeUuid(value, errorCode = 'ERR_INVALID_ID') {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!UUID_PATTERN.test(clean)) {
    throw AppError.badRequest('Invalid identifier format', errorCode);
  }
  return clean;
}

function assertSafeResourceId(value, errorCode = 'ERR_INVALID_ID') {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!RESOURCE_ID_PATTERN.test(clean)) {
    throw AppError.badRequest('Invalid identifier format', errorCode);
  }
  return clean;
}

function assertSafeIntId(value, errorCode = 'ERR_INVALID_ID') {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw AppError.badRequest('Invalid numeric identifier', errorCode);
  }
  return num;
}

function isBlockedHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return true;
  }
  const normalizedV4 = normalizeIpv4FromHost(host);
  if (normalizedV4) return isPrivateOrReservedIp(normalizedV4);
  if (host.includes(':')) return isPrivateOrReservedIp(host);
  return false;
}

function assertSafeHttpUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch (urlErr) {
    process.stderr.write(`[pteroClient.core] invalid pull url: ${urlErr?.message || urlErr}\n`);
    throw AppError.badRequest('Invalid URL', 'ERR_INVALID_PULL_URL');
  }
  if (!['http:', 'https:'].includes(parsed.protocol) || isBlockedHost(parsed.hostname)) {
    throw AppError.badRequest('Disallowed URL target', 'ERR_INVALID_PULL_URL');
  }
  return parsed.toString();
}

async function assertSafeHttpUrlAsync(rawUrl) {
  const parsed = assertSafeHttpUrl(rawUrl);
  const urlObj = new URL(parsed);
  if (isBlockedHost(urlObj.hostname)) {
    throw AppError.badRequest('Disallowed URL target', 'ERR_INVALID_PULL_URL');
  }
  try {
    const safe = await assertSafeExternalUrl(parsed, { allowedProtocols: ['http:', 'https:'] });
    return safe.url.toString();
  } catch (err) {
    throw AppError.badRequest(err?.message || 'Disallowed URL target', 'ERR_INVALID_PULL_URL');
  }
}

const clientApi = createPanelAxios('/api/client', getClientApiKey, 15000);
const executeClientRequest = createPanelExecutor({
  failureThreshold: 5,
  resetTimeout: 30000,
  capacity: parsePositiveNumberEnv('PTERO_CLIENT_CAPACITY', 240, 1, 5000),
  refillRate: parsePositiveNumberEnv('PTERO_CLIENT_REFILL_RATE', 4, 0.1, 1000),
});
const executeClientBackgroundRequest = createPanelExecutor({
  capacity: parsePositiveNumberEnv('PTERO_BG_CAPACITY', 60, 1, 2000),
  refillRate: parsePositiveNumberEnv('PTERO_BG_REFILL_RATE', 1, 0.05, 500),
  breaker: executeClientRequest.breaker,
});

module.exports = {
  POWER_SIGNALS,
  MAX_COMMAND_LENGTH,
  MAX_FILE_PATH_LENGTH,
  MAX_FILE_CONTENT_BYTES,
  isClientApiConfigured,
  getClientApiStatus,
  assertClientApiConfigured,
  assertValidIdentifier,
  assertValidSignal,
  assertValidCommand,
  assertSafePath,
  assertSafeRelativeName,
  assertSafeUuid,
  assertSafeResourceId,
  assertSafeIntId,
  assertSafeHttpUrl,
  assertSafeHttpUrlAsync,
  clientApi,
  executeClientRequest,
  executeClientBackgroundRequest,
};
