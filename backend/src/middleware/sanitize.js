const { isWebhookRequest, stripUnsafeKeys } = require('./security');

function sanitizeValue(value) {
  if (value === null || typeof value !== 'object') return value;
  return stripUnsafeKeys(value, { stripMongoKeys: true });
}

function sanitize(req, _res, next) {
  if (isWebhookRequest(req)) return next();
  if (req.body && typeof req.body === 'object') req.body = sanitizeValue(req.body);
  if (req.query && typeof req.query === 'object') req.query = sanitizeValue(req.query);
  if (req.params && typeof req.params === 'object') req.params = sanitizeValue(req.params);
  next();
}

module.exports = { sanitize, sanitizeValue };
