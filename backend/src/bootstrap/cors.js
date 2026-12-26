const cors = require('cors');

function resolveAllowedOrigin() {
  const allowedOrigin = process.env.FRONTEND_URL;
  if (!allowedOrigin) {
    process.stderr.write('FATAL: FRONTEND_URL environment variable is required\n');
    process.exit(1);
  }
  return allowedOrigin.replace(/\/+$/, '');
}

function normalizeOrigin(raw) {
  try {
    const u = new URL(String(raw).trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.origin;
  } catch {
    return null;
  }
}

function parseAllowedOrigins(envUrl) {
  const list = [];
  const primary = normalizeOrigin(envUrl);
  if (primary) list.push(primary);
  const extra = process.env.ALLOWED_ORIGINS;
  if (extra) {
    for (const part of String(extra).split(',')) {
      const normalized = normalizeOrigin(part);
      if (normalized && !list.includes(normalized)) list.push(normalized);
    }
  }
  if (process.env.NODE_ENV !== 'production') {
    for (const devOrigin of ['http://localhost:3000', 'http://127.0.0.1:3000']) {
      if (!list.includes(devOrigin)) list.push(devOrigin);
    }
  }
  return list;
}

function isOriginAllowed(origin, _req, allowedOrigins) {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  return allowedOrigins.includes(normalized);
}

function createCorsMiddleware(allowedOrigin) {
  const allowedOrigins = parseAllowedOrigins(allowedOrigin);
  const corsHandler = cors((req, callback) => {
    const origin = req.headers.origin;
    if (!origin) {
      return callback(null, { origin: false });
    }
    const normalized = normalizeOrigin(origin);
    if (normalized && allowedOrigins.includes(normalized)) {
      return callback(null, {
        origin: normalized,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: [
          'Content-Type',
          'Authorization',
          'Cache-Control',
          'Pragma',
          'If-Modified-Since',
          'If-None-Match',
        ],
      });
    }
    return callback(null, { origin: false });
  });

  return (req, res, next) => {
    const origin = req.headers.origin;
    if (req.method === 'OPTIONS' && origin && !isOriginAllowed(origin, req, allowedOrigins)) {
      return res.status(403).json({
        error: 'ERR_CORS_FORBIDDEN',
        message: 'Origin not allowed',
        details: null,
      });
    }
    return corsHandler(req, res, next);
  };
}

module.exports = {
  resolveAllowedOrigin,
  parseAllowedOrigins,
  isOriginAllowed,
  createCorsMiddleware,
};
