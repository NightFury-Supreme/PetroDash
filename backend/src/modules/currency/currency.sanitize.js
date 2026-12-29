const {
  SUPPORTED_CURRENCY_CODES,
  normalizeCurrencyCode,
  isKnownSupportedCurrency,
} = require('../../config/currencies');

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeRatesMap(raw, { restrictToCatalog = false } = {}) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, val] of Object.entries(raw)) {
    if (typeof key !== 'string' || FORBIDDEN_KEYS.has(key)) continue;
    const code = normalizeCurrencyCode(key, '');
    if (!code || (restrictToCatalog && !SUPPORTED_CURRENCY_CODES.has(code))) continue;
    const num = Number(val);
    if (Number.isFinite(num) && num > 0 && num < 10000000) out[code] = num;
  }
  return out;
}

function sanitizeCurrencyGateways(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, val] of Object.entries(raw)) {
    if (typeof key !== 'string' || FORBIDDEN_KEYS.has(key)) continue;
    const code = normalizeCurrencyCode(key, '');
    if (!code || !SUPPORTED_CURRENCY_CODES.has(code) || !val || typeof val !== 'object') continue;
    const entry = {};
    if (typeof val.paypal === 'boolean') entry.paypal = val.paypal;
    if (typeof val.razorpay === 'boolean') entry.razorpay = val.razorpay;
    if (Object.keys(entry).length > 0) out[code] = entry;
  }
  return out;
}

function mergeCurrencyGateways(existing, incoming) {
  const next = sanitizeCurrencyGateways(existing);
  const updatedKeys = [];
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return { next, updatedKeys };
  for (const [key, val] of Object.entries(incoming)) {
    if (typeof key !== 'string' || FORBIDDEN_KEYS.has(key)) continue;
    const code = normalizeCurrencyCode(key, '');
    if (!isKnownSupportedCurrency(code) || !val || typeof val !== 'object') continue;
    const cur = { ...(next[code] || {}) };
    if (typeof val.paypal === 'boolean') cur.paypal = val.paypal;
    if (typeof val.razorpay === 'boolean') cur.razorpay = val.razorpay;
    next[code] = cur;
    updatedKeys.push(code);
  }
  return { next, updatedKeys };
}

module.exports = {
  sanitizeRatesMap,
  sanitizeCurrencyGateways,
  mergeCurrencyGateways,
};
