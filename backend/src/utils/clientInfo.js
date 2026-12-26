const net = require('net');
const geoip = require('geoip-lite');
const { getOrSetCache } = require('../lib/redis');
const { isPrivateOrReservedIp } = require('../lib/ssrfGuard');

function normalizeIp(raw) {
  if (!raw || typeof raw !== 'string') return 'unknown';
  let trimmed = raw.trim();
  if (!trimmed) return 'unknown';
  if (trimmed.includes(',')) trimmed = trimmed.split(',')[0].trim();
  if (trimmed === '::1' || trimmed === '::ffff:127.0.0.1') return '127.0.0.1';
  if (trimmed.startsWith('::ffff:')) {
    const mapped = trimmed.slice(7);
    if (net.isIPv4(mapped)) return mapped;
  }
  return trimmed;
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
    const displayNames = new Intl.DisplayNames(['en'], { type: 'region' });
    return displayNames.of(countryCode.toUpperCase()) || countryCode;
  } catch {
    return countryCode;
  }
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

  const cacheKey = `geo:ip:${cleanIp}`;
  return getOrSetCache(
    cacheKey,
    async () => {
      try {
        const geo = geoip.lookup(cleanIp);
        if (geo && geo.country) {
          const parts = [geo.city || '', geo.region || '', getCountryName(geo.country)].filter(
            (p) => p && typeof p === 'string' && p.trim().length > 0
          );
          if (parts.length > 0) return parts.join(', ');
        }
      } catch (geoError) {
        process.stderr.write(`[ClientInfo] geoip lookup failed: ${geoError.message}\n`);
      }
      return 'Unknown Location';
    },
    604800
  );
}

module.exports = {
  resolveClientIp,
  resolveUserAgent,
  resolveClientLocation,
};
