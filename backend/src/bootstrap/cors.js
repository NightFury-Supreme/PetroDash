const cors = require('cors');

function resolveAllowedOrigin() {
  const allowedOrigin = process.env.FRONTEND_URL;
  if (!allowedOrigin) {
    process.stderr.write('FATAL: FRONTEND_URL environment variable is required\n');
    process.exit(1);
  }
  return allowedOrigin;
}

function parseAllowedOrigins(envUrl) {
  try {
    const u = new URL(envUrl);
    const altProtocol = u.protocol === 'https:' ? 'http:' : 'https:';
    return [envUrl.replace(/\/+$/, ''), `${altProtocol}//${u.host}`];
  } catch {
    return [envUrl.replace(/\/+$/, '')];
  }
}

function isOriginAllowed(origin, req, allowedOrigins) {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  try {
    const originUrl = new URL(origin);
    const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
    if (hostHeader) {
      const hostOnly = hostHeader.split(':')[0].toLowerCase();
      if (originUrl.hostname.toLowerCase() === hostOnly) {
        return true;
      }
    }
  } catch {}
  return false;
}

function createCorsMiddleware(allowedOrigin) {
  const allowedOrigins = parseAllowedOrigins(allowedOrigin);
  return cors((req, callback) => {
    const origin = req.headers.origin;
    if (isOriginAllowed(origin, req, allowedOrigins)) {
      return callback(null, {
        origin: true,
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
}

module.exports = {
  resolveAllowedOrigin,
  parseAllowedOrigins,
  isOriginAllowed,
  createCorsMiddleware,
};
