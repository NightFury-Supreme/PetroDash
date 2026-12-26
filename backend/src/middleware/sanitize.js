const { isWebhookRequest } = require('./security');

function sanitizeValue(value) {
  try {
    return JSON.parse(JSON.stringify(value, (k, v) => {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return undefined;
      if (k.includes('$') || k.includes('.')) return undefined;
      return v;
    }));
  } catch (err) {
    process.stderr.write(`[Sanitize] Serialization failed: ${err.message}\n`);
    return {};
  }
}

function sanitize(req, _res, next) {
  if (isWebhookRequest(req)) return next();
  if (req.body && typeof req.body === 'object') req.body = sanitizeValue(req.body);
  if (req.query && typeof req.query === 'object') req.query = sanitizeValue(req.query);
  if (req.params && typeof req.params === 'object') req.params = sanitizeValue(req.params);
  next();
}

module.exports = { sanitize, sanitizeValue };
