const crypto = require('crypto');

const SAFE_REQUEST_ID_RE = /^[A-Za-z0-9._-]{1,64}$/;

function requestIdMiddleware(req, res, next) {
  const incoming = typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'].trim() : '';
  req.requestId = SAFE_REQUEST_ID_RE.test(incoming) ? incoming : crypto.randomUUID();
  res.setHeader('X-Request-Id', req.requestId);
  next();
}

module.exports = requestIdMiddleware;
