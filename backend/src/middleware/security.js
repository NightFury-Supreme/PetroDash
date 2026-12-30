const helmet = require('helmet');

const PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), payment=(self), usb=()';
const UNSAFE_PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isWebhookRequest(req) {
  const pathOnly = String(req.originalUrl || req.url || '')
    .split('?')[0]
    .replace(/\/+$/, '')
    .toLowerCase();
  return pathOnly === '/api/paypal/webhook' || pathOnly === '/api/razorpay/webhook';
}

function buildHelmetOptions({ enableHttpsSecurity }) {
  return {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: [
          "'self'",
          'data:',
          'https://cdn.discordapp.com',
          'https://lh3.googleusercontent.com',
          'https://www.gravatar.com',
        ],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'"],
        frameSrc: ["'none'"],
        objectSrc: ["'none'"],
        upgradeInsecureRequests: enableHttpsSecurity ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    frameguard: { action: 'deny' },
    hsts: enableHttpsSecurity
      ? {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true,
      }
      : false,
    noSniff: true,
    xssFilter: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  };
}

function securityHeaders() {
  const httpsHelmet = helmet(buildHelmetOptions({ enableHttpsSecurity: true }));
  const httpHelmet = helmet(buildHelmetOptions({ enableHttpsSecurity: false }));

  return (req, res, next) => {
    res.setHeader('Permissions-Policy', PERMISSIONS_POLICY);
    const isPlainHttpDev = process.env.NODE_ENV !== 'production' && !req.secure;
    return (isPlainHttpDev ? httpHelmet : httpsHelmet)(req, res, next);
  };
}

function cleanObjectRecursive(value, stripMongoKeys, seen) {
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return undefined;
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      const arr = [];
      for (let i = 0; i < value.length; i += 1) {
        const cleaned = cleanObjectRecursive(value[i], stripMongoKeys, seen);
        arr.push(cleaned === undefined ? null : cleaned);
      }
      return arr;
    }
    if (value instanceof Date) return value;
    const entries = [];
    for (const key of Object.keys(value)) {
      if (UNSAFE_PROTO_KEYS.has(key)) continue;
      if (stripMongoKeys && (key.includes('$') || key.includes('.'))) continue;
      const cleaned = cleanObjectRecursive(value[key], stripMongoKeys, seen);
      if (cleaned !== undefined) entries.push([key, cleaned]);
    }
    return Object.fromEntries(entries);
  } finally {
    seen.delete(value);
  }
}

function stripUnsafeKeys(obj, options = {}) {
  if (!obj || typeof obj !== 'object') return obj;
  try {
    return cleanObjectRecursive(obj, Boolean(options.stripMongoKeys), new WeakSet());
  } catch (err) {
    process.stderr.write(`[Security] Failed to sanitize payload keys: ${err.message}\n`);
    return {};
  }
}

function sanitizeInput(req, _res, next) {
  if (isWebhookRequest(req)) return next();
  if (req.body && typeof req.body === 'object') {
    req.body = stripUnsafeKeys(req.body, { stripMongoKeys: true });
  }
  if (req.query && typeof req.query === 'object') {
    req.query = stripUnsafeKeys(req.query, { stripMongoKeys: true });
  }
  if (req.params && typeof req.params === 'object') {
    req.params = stripUnsafeKeys(req.params, { stripMongoKeys: true });
  }
  next();
}

function securityLogging(req, res, next) {
  const startTime = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const level = res.statusCode >= 500 ? 'ERROR' : res.statusCode >= 400 ? 'WARN' : 'INFO';
    const safePath = (req.path || '').replace(/[\r\n]/g, '');
    const safeIp = (req.ip || '').replace(/[\r\n]/g, '');
    const safeMethod = (req.method || '').replace(/[\r\n]/g, '');
    process.stdout.write(`[${level}] ${safeMethod} ${safePath} ${res.statusCode} ${duration}ms - ${safeIp}\n`);
  });
  next();
}

module.exports = {
  securityHeaders,
  sanitizeInput,
  securityLogging,
  stripUnsafeKeys,
  isWebhookRequest,
};
