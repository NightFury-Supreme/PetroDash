const axios = require('axios');

const ANTI_BYPASS_ENDPOINT = 'https://publisher.linkvertise.com/api/v1/anti_bypassing';
const TOKEN_OR_HASH_RE = /^[A-Za-z0-9]{64}$/;

function buildLinkvertiseUrl(template, targetUrl) {
  const raw = String(template || '').trim();
  if (!raw) return '';
  let url = raw
    .replace(/\?o=sharing/g, '')
    .replace(/&o=sharing/g, '')
    .replace(/\/+$/, '');
  if (url.includes('/dynamic')) {
    url = url.split('/dynamic')[0];
  }
  const encodedTargetB64 = encodeURIComponent(Buffer.from(targetUrl, 'utf8').toString('base64'));
  return `${url}/dynamic?r=${encodedTargetB64}&o=sharing`;
}

function parseAntiBypassResponse(data) {
  if (data === true) return { ok: true, reason: 'verified' };
  if (data === false) return { ok: false, reason: 'hash_not_found' };

  if (typeof data === 'string') {
    const normalized = data.trim().replace(/^["'“”]+|["'“”]+$/g, '').toLowerCase().replace(/\.$/, '').trim();
    if (normalized === 'true' || normalized === 'ok' || normalized === 'success') {
      return { ok: true, reason: 'verified' };
    }
    if (normalized.includes('hash was found') || normalized.includes('found and deleted')) {
      return { ok: true, reason: 'verified' };
    }
    if (normalized === 'invalid token' || normalized.includes('authentication token not valid')) {
      return { ok: false, reason: 'invalid_token' };
    }
    if (normalized === 'false' || normalized.includes('hash could not be found') || normalized.includes('hash not found')) {
      return { ok: false, reason: 'hash_not_found' };
    }
    return { ok: false, reason: 'verification_failed' };
  }

  if (data && typeof data === 'object') {
    if (data.status === true || data.success === true || data.valid === true || data.verified === true) {
      return { ok: true, reason: 'verified' };
    }
    if (data.error === true || data.success === false || data.valid === false || data.status === false) {
      const errText = Array.isArray(data.messages) ? data.messages.join(' ') : (data.msg || data.message || data.response || data.result);
      return typeof errText === 'string' ? parseAntiBypassResponse(errText) : { ok: false, reason: 'hash_not_found' };
    }
    const candidate = data.status ?? data.response ?? data.result ?? data.message ?? data.msg;
    if (candidate !== undefined) return parseAntiBypassResponse(candidate);
    if (data.data !== undefined) return parseAntiBypassResponse(data.data);
  }

  return { ok: false, reason: 'verification_failed' };
}

async function verifyLinkvertiseHash(token, hash) {
  const cleanToken = String(token || '').trim();
  const cleanHash = String(hash || '').trim();
  if (!TOKEN_OR_HASH_RE.test(cleanToken)) return { ok: false, reason: 'invalid_token_format' };
  if (!TOKEN_OR_HASH_RE.test(cleanHash)) return { ok: false, reason: 'invalid_hash_format' };

  try {
    const res = await axios.post(ANTI_BYPASS_ENDPOINT, null, {
      params: { token: cleanToken, hash: cleanHash },
      headers: {
        'User-Agent': 'PteroDash/1.0',
        Accept: 'application/json, text/plain, */*',
      },
      timeout: 8000,
      validateStatus: () => true,
    });
    if (res.status >= 200 && res.status < 300) {
      return parseAntiBypassResponse(res.data);
    }
    if (res.data !== undefined && res.data !== null && res.data !== '') {
      const parsed = parseAntiBypassResponse(res.data);
      if (!parsed.ok && parsed.reason !== 'verification_failed') return parsed;
    }
    return { ok: false, reason: 'request_failed' };
  } catch (err) {
    process.stderr.write(`[Earn] verifyLinkvertiseHash failed: ${err?.code || err?.message || 'network_error'}\n`);
    return { ok: false, reason: 'request_failed' };
  }
}

module.exports = {
  ANTI_BYPASS_ENDPOINT,
  TOKEN_OR_HASH_RE,
  buildLinkvertiseUrl,
  parseAntiBypassResponse,
  verifyLinkvertiseHash,
};
