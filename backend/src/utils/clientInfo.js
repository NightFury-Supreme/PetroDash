const net = require('net');
const geoip = require('geoip-lite');
const { isPrivateOrReservedIp } = require('../lib/ssrfGuard');

const REGION_DISPLAY_NAMES = new Intl.DisplayNames(['en'], { type: 'region' });
const GEO_CACHE_MAX_ENTRIES = 5000;
const GEO_CACHE_TTL_MS = 3600 * 1000;
const geoCache = new Map();
const TRUST_PRESET_CIDRS = {
  loopback: ['127.0.0.0/8', '::1/128'],
  linklocal: ['169.254.0.0/16', 'fe80::/10'],
  uniquelocal: ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', 'fc00::/7'],
};
const blockListCache = new Map();

function unwrapIpv4Mapped(ip) {
  if (!ip || typeof ip !== 'string') return '';
  const trimmed = ip.trim();
  if (trimmed.startsWith('::ffff:')) {
    const mapped = trimmed.slice(7);
    if (net.isIPv4(mapped)) return mapped;
  }
  return trimmed;
}

function stripIpv6Prefix(ip) {
  const unwrapped = unwrapIpv4Mapped(ip);
  if (unwrapped === '::1') return '127.0.0.1';
  return unwrapped;
}

function normalizeIp(raw) {
  if (!raw || typeof raw !== 'string') return 'unknown';
  let trimmed = raw.trim();
  if (!trimmed) return 'unknown';
  if (trimmed.includes(',')) trimmed = trimmed.split(',')[0].trim();
  return stripIpv6Prefix(trimmed) || 'unknown';
}

function buildTrustBlockList(trustProxy) {
  const entries = Array.isArray(trustProxy) ? trustProxy : [trustProxy];
  const cacheKey = entries.join(',');
  const existing = blockListCache.get(cacheKey);
  if (existing) return existing;
  const blockList = new net.BlockList();
  for (const rawEntry of entries) {
    const entry = String(rawEntry || '').trim();
    const expanded = TRUST_PRESET_CIDRS[entry.toLowerCase()] || [entry];
    for (const item of expanded) {
      if (item.includes('/')) {
        const [addr, prefixRaw] = item.split('/');
        const version = net.isIP(addr);
        if (version === 4) blockList.addSubnet(addr, Number(prefixRaw), 'ipv4');
        else if (version === 6) blockList.addSubnet(addr, Number(prefixRaw), 'ipv6');
      } else {
        const unwrapped = unwrapIpv4Mapped(item);
        const version = net.isIP(unwrapped);
        if (version === 4) blockList.addAddress(unwrapped, 'ipv4');
        else if (version === 6) blockList.addAddress(unwrapped, 'ipv6');
      }
    }
  }
  if (blockListCache.size >= 16) blockListCache.clear();
  blockListCache.set(cacheKey, blockList);
  return blockList;
}

function resolveSocketIp(req, trustProxy = 1) {
  const cleanRemote = unwrapIpv4Mapped(req?.socket?.remoteAddress || '');
  if (!cleanRemote) return null;
  if (!trustProxy || trustProxy === 0) return stripIpv6Prefix(cleanRemote);
  const xff = req?.headers?.['x-forwarded-for'];
  if (!xff || typeof xff !== 'string') return stripIpv6Prefix(cleanRemote);
  const hops = xff.split(',').map((h) => unwrapIpv4Mapped(h)).filter(Boolean);
  if (hops.length === 0) return stripIpv6Prefix(cleanRemote);

  if (typeof trustProxy === 'number') {
    let resolved = cleanRemote;
    const maxHops = Math.min(Math.max(0, Math.floor(trustProxy)), hops.length);
    for (let i = 1; i <= maxHops; i += 1) {
      const candidate = hops[hops.length - i];
      if (!net.isIP(candidate)) break;
      resolved = candidate;
    }
    return stripIpv6Prefix(resolved);
  }

  const blockList = buildTrustBlockList(trustProxy);
  const checkTrusted = (addr) => {
    const version = net.isIP(addr);
    if (version === 4) return blockList.check(addr, 'ipv4');
    if (version === 6) return blockList.check(addr, 'ipv6');
    return false;
  };
  let current = cleanRemote;
  if (!checkTrusted(current)) return stripIpv6Prefix(current);
  for (let i = hops.length - 1; i >= 0; i -= 1) {
    const candidate = hops[i];
    if (!net.isIP(candidate)) break;
    current = candidate;
    if (!checkTrusted(candidate)) break;
  }
  return stripIpv6Prefix(current);
}

function resolveClientIp(req, metadata = {}) {
  const raw = req?.ip
    || req?.socket?.remoteAddress
    || req?.connection?.remoteAddress
    || metadata?.ip
    || 'unknown';
  return normalizeIp(raw);
}

function resolveUserAgent(req, metadata = {}) {
  let ua = null;
  if (typeof req?.get === 'function') {
    ua = req.get('user-agent');
  } else if (typeof req?.header === 'function') {
    ua = req.header('user-agent');
  }
  if (!ua) {
    ua = req?.headers?.['user-agent']
      || req?.headers?.['User-Agent']
      || req?.userAgent
      || metadata?.userAgent;
  }
  if (typeof ua === 'string') {
    const trimmed = ua.trim();
    if (trimmed.length > 0) return trimmed;
  }
  return 'unknown';
}

function getCountryName(countryCode) {
  if (!countryCode || typeof countryCode !== 'string' || countryCode.length !== 2) {
    return countryCode || '';
  }
  try {
    return REGION_DISPLAY_NAMES.of(countryCode.toUpperCase()) || countryCode;
  } catch {
    return countryCode;
  }
}

function readGeoCache(ip) {
  const entry = geoCache.get(ip);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    geoCache.delete(ip);
    return null;
  }
  geoCache.delete(ip);
  geoCache.set(ip, entry);
  return entry.value;
}

function writeGeoCache(ip, value) {
  if (geoCache.size >= GEO_CACHE_MAX_ENTRIES) {
    const oldestKey = geoCache.keys().next().value;
    if (oldestKey !== undefined) geoCache.delete(oldestKey);
  }
  geoCache.delete(ip);
  geoCache.set(ip, { value, expiresAt: Date.now() + GEO_CACHE_TTL_MS });
}

async function resolveClientLocation(req, explicitIp = null) {
  const cfCountry = req?.headers?.['cf-ipcountry'];
  const cfCity = req?.headers?.['cf-ipcity'];
  const cfRegion = req?.headers?.['cf-region'] || req?.headers?.['cf-region-code'];
  if (req?.headers?.['cf-ray'] && cfCountry && typeof cfCountry === 'string' && cfCountry !== 'XX' && cfCountry !== 'T1') {
    const parts = [cfCity, cfRegion, getCountryName(cfCountry)].filter((p) => p && typeof p === 'string' && p.trim().length > 0);
    if (parts.length > 0) return parts.join(', ');
  }

  const cleanIp = normalizeIp(explicitIp || resolveClientIp(req));
  if (!cleanIp || cleanIp === 'unknown' || !net.isIP(cleanIp) || isPrivateOrReservedIp(cleanIp)) {
    return 'Local Network';
  }

  const cached = readGeoCache(cleanIp);
  if (cached !== null) return cached;

  let resolved = 'Unknown Location';
  try {
    const geo = geoip.lookup(cleanIp);
    if (geo && geo.country) {
      const parts = [geo.city || '', geo.region || '', getCountryName(geo.country)].filter(
        (p) => p && typeof p === 'string' && p.trim().length > 0
      );
      if (parts.length > 0) resolved = parts.join(', ');
    }
  } catch (geoError) {
    process.stderr.write(`[ClientInfo] geoip lookup failed: ${geoError.message}\n`);
  }
  writeGeoCache(cleanIp, resolved);
  return resolved;
}

module.exports = {
  resolveSocketIp,
  resolveClientIp,
  resolveUserAgent,
  resolveClientLocation,
};
