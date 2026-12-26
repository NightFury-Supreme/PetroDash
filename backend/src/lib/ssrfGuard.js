const dns = require('dns').promises;
const http = require('http');
const https = require('https');
const net = require('net');
const AppError = require('../utils/AppError');

const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 10000;

function parseIpv4Bytes(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return nums;
}

function isBlockedIpv4(ip) {
  const b = parseIpv4Bytes(ip);
  if (!b) return true;
  const [a, c, d] = b;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && c >= 64 && c <= 127) return true;
  if (a === 169 && c === 254) return true;
  if (a === 172 && c >= 16 && c <= 31) return true;
  if (a === 192 && c === 0 && (d === 0 || d === 2)) return true;
  if (a === 192 && c === 168) return true;
  if (a === 198 && (c === 18 || c === 19)) return true;
  if (a === 198 && c === 51 && d === 100) return true;
  if (a === 203 && c === 0 && d === 113) return true;
  if (a >= 224) return true;
  return false;
}

function expandIpv6(raw) {
  let addr = raw.toLowerCase();
  const zoneIdx = addr.indexOf('%');
  if (zoneIdx !== -1) addr = addr.slice(0, zoneIdx);
  if (addr.includes('.')) {
    const lastColon = addr.lastIndexOf(':');
    const v4 = parseIpv4Bytes(addr.slice(lastColon + 1));
    if (!v4) return null;
    const h1 = ((v4[0] << 8) | v4[1]).toString(16);
    const h2 = ((v4[2] << 8) | v4[3]).toString(16);
    addr = `${addr.slice(0, lastColon)}:${h1}:${h2}`;
  }
  const halves = addr.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - (left.length + right.length);
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  const groups = [...left, ...Array(Math.max(missing, 0)).fill('0'), ...right];
  if (groups.length !== 8) return null;
  const words = groups.map((g) => parseInt(g, 16));
  if (words.some((w) => !Number.isInteger(w) || w < 0 || w > 0xffff)) return null;
  return words;
}

function wordsToIpv4(w1, w2) {
  return `${(w1 >> 8) & 0xff}.${w1 & 0xff}.${(w2 >> 8) & 0xff}.${w2 & 0xff}`;
}

function isBlockedIpv6(ip) {
  const w = expandIpv6(ip);
  if (!w) return true;
  const isZeroPrefix = w[0] === 0 && w[1] === 0 && w[2] === 0 && w[3] === 0 && w[4] === 0;
  if (isZeroPrefix && w[5] === 0 && w[6] === 0 && (w[7] === 0 || w[7] === 1)) return true;
  if (isZeroPrefix && (w[5] === 0xffff || w[5] === 0)) {
    return isBlockedIpv4(wordsToIpv4(w[6], w[7]));
  }
  if (w[0] === 0x0064 && w[1] === 0xff9b && w[2] === 0 && w[3] === 0 && w[4] === 0 && w[5] === 0) {
    return isBlockedIpv4(wordsToIpv4(w[6], w[7]));
  }
  if (w[0] === 0x2002) {
    return isBlockedIpv4(wordsToIpv4(w[1], w[2]));
  }
  if (w[0] === 0x2001 && w[1] === 0x0000) return true;
  if (w[0] === 0x2001 && w[1] === 0x0db8) return true;
  if ((w[0] & 0xfe00) === 0xfc00) return true;
  if ((w[0] & 0xffc0) === 0xfe80) return true;
  if ((w[0] & 0xff00) === 0xff00) return true;
  return false;
}

function isPrivateOrReservedIp(ip) {
  if (!ip || typeof ip !== 'string') return true;
  const clean = ip.trim().replace(/^\[|\]$/g, '');
  const version = net.isIP(clean);
  if (version === 4) return isBlockedIpv4(clean);
  if (version === 6) return isBlockedIpv6(clean);
  return true;
}

function normalizeIpv4FromHost(hostname) {
  const clean = String(hostname || '').trim().replace(/^\[|\]$/g, '');
  if (net.isIPv4(clean)) return clean;
  if (/^\d+$/.test(clean)) {
    const n = Number(clean);
    if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) return null;
    return `${(n >>> 24) & 0xff}.${(n >>> 16) & 0xff}.${(n >>> 8) & 0xff}.${n & 0xff}`;
  }
  if (/^0x[0-9a-f]+$/i.test(clean)) {
    const n = parseInt(clean, 16);
    if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) return null;
    return `${(n >>> 24) & 0xff}.${(n >>> 16) & 0xff}.${(n >>> 8) & 0xff}.${n & 0xff}`;
  }
  return null;
}

async function assertSafeExternalUrl(rawUrl, options = {}) {
  const allowedProtocols = options.allowedProtocols || ['http:', 'https:'];
  const allowCredentials = Boolean(options.allowCredentials);
  const allowedExactHosts = Array.isArray(options.allowedExactHosts)
    ? new Set(options.allowedExactHosts.map((h) => String(h || '').toLowerCase().replace(/^\[|\]$/g, '')).filter(Boolean))
    : null;
  let url;
  try {
    url = new URL(String(rawUrl));
  } catch {
    throw new AppError('Invalid external URL', 400, 'ERR_SSRF_BLOCKED');
  }
  if (!allowedProtocols.includes(url.protocol)) {
    throw new AppError('Unsupported URL protocol', 400, 'ERR_SSRF_BLOCKED');
  }
  if (!allowCredentials && (url.username || url.password)) {
    throw new AppError('URL credentials are not allowed', 400, 'ERR_SSRF_BLOCKED');
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const hostLower = hostname.toLowerCase();
  const isExplicitlyAllowedHost = Boolean(allowedExactHosts && allowedExactHosts.has(hostLower));
  if (!hostname || (!isExplicitlyAllowedHost && (hostLower === 'localhost' || hostLower.endsWith('.localhost')))) {
    throw new AppError('Target host is not allowed', 400, 'ERR_SSRF_BLOCKED');
  }
  const normalizedV4 = normalizeIpv4FromHost(hostname);
  if (normalizedV4) {
    if (!isExplicitlyAllowedHost && isPrivateOrReservedIp(normalizedV4)) {
      throw new AppError('Target address is not allowed', 400, 'ERR_SSRF_BLOCKED');
    }
    return {
      url,
      hostname,
      address: normalizedV4,
      family: 4,
      addresses: [{ address: normalizedV4, family: 4 }],
    };
  }
  if (net.isIPv6(hostname)) {
    if (!isExplicitlyAllowedHost && isPrivateOrReservedIp(hostname)) {
      throw new AppError('Target address is not allowed', 400, 'ERR_SSRF_BLOCKED');
    }
    return {
      url,
      hostname,
      address: hostname,
      family: 6,
      addresses: [{ address: hostname, family: 6 }],
    };
  }
  let addresses;
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new AppError('Could not resolve target host', 400, 'ERR_SSRF_DNS_FAILED');
  }
  if (!Array.isArray(addresses) || addresses.length === 0) {
    throw new AppError('Target host resolved to no addresses', 400, 'ERR_SSRF_DNS_FAILED');
  }
  if (!isExplicitlyAllowedHost) {
    for (const entry of addresses) {
      if (isPrivateOrReservedIp(entry.address)) {
        throw new AppError('Target resolves to a private or reserved address', 400, 'ERR_SSRF_BLOCKED');
      }
    }
  }
  return {
    url,
    hostname,
    address: addresses[0].address,
    family: addresses[0].family,
    addresses,
  };
}

function executePinnedRequest(target, fetchOptions) {
  const {
    method = 'GET',
    headers = {},
    body = null,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxBytes = DEFAULT_MAX_BYTES,
  } = fetchOptions;
  const transport = target.url.protocol === 'https:' ? https : http;
  const reqOptions = {
    protocol: target.url.protocol,
    hostname: target.hostname,
    port: target.url.port || (target.url.protocol === 'https:' ? 443 : 80),
    path: `${target.url.pathname}${target.url.search}`,
    method,
    headers,
    lookup: (_host, opts, cb) => {
      if (opts && opts.all) {
        return cb(null, target.addresses);
      }
      return cb(null, target.address, target.family);
    },
    servername: net.isIP(target.hostname) ? undefined : target.hostname,
  };

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve(value);
    };

    const req = transport.request(reqOptions, (res) => {
      const chunks = [];
      let total = 0;
      res.on('data', (chunk) => {
        total += chunk.length;
        if (total > maxBytes) {
          res.destroy();
          req.destroy();
          return finish(new AppError('External response exceeded size limit', 413, 'ERR_SSRF_SIZE_LIMIT'));
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        const status = res.statusCode || 0;
        finish(null, {
          ok: status >= 200 && status < 300,
          status,
          headers: res.headers,
          buffer,
          url: target.url.toString(),
        });
      });
      res.on('error', (err) => finish(err));
    });

    req.setTimeout(timeoutMs, () => {
      req.destroy(new AppError('External request timed out', 504, 'ERR_SSRF_TIMEOUT'));
    });
    req.on('error', (err) => finish(err));
    if (body !== null && body !== undefined) {
      req.write(body);
    }
    req.end();
  });
}

async function safeFetchExternal(rawUrl, fetchOptions = {}, guardOptions = {}) {
  const maxRedirects = Number.isInteger(fetchOptions.maxRedirects) ? fetchOptions.maxRedirects : 0;
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const target = await assertSafeExternalUrl(currentUrl, guardOptions);
    const response = await executePinnedRequest(target, fetchOptions);
    if (response.status >= 300 && response.status < 400 && response.headers.location) {
      if (hop === maxRedirects) {
        throw new AppError('External redirect blocked', 400, 'ERR_SSRF_REDIRECT_BLOCKED');
      }
      currentUrl = new URL(response.headers.location, target.url).toString();
      continue;
    }
    return response;
  }
  throw new AppError('External redirect limit exceeded', 400, 'ERR_SSRF_REDIRECT_BLOCKED');
}

module.exports = {
  isPrivateOrReservedIp,
  normalizeIpv4FromHost,
  assertSafeExternalUrl,
  safeFetchExternal,
};
