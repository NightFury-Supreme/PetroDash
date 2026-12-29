const helmet = require('helmet');

const PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), payment=(self), usb=()';

function isWebhookRequest(req) {
  const pathOnly = String(req.originalUrl || req.url || '').split('?')[0].replace(/\/+$/, '');
  return pathOnly === '/api/paypal/webhook' || pathOnly === '/api/razorpay/webhook';
}

function securityHeaders() {
  const helmetMiddleware = helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'https:', 'https://cdn.discordapp.com', 'https://lh3.googleusercontent.com'],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'"],
        frameSrc: ["'none'"],
        objectSrc: ["'none'"],
        upgradeInsecureRequests: [],
      },
    },
    crossOriginEmbedderPolicy: false,
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
    noSniff: true,
    xssFilter: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });

  return (req, res, next) => {
    res.setHeader('Permissions-Policy', PERMISSIONS_POLICY);
    helmetMiddleware(req, res, next);
  };
}

function stripUnsafeKeys(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  try {
    return JSON.parse(JSON.stringify(obj, (k, v) => {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return undefined;
      return v;
    }));
  } catch (err) {
    process.stderr.write(`[Security] Failed to sanitize payload keys: ${err.message}\n`);
    return obj;
  }
}

function sanitizeInput(req, _res, next) {
  if (isWebhookRequest(req)) return next();
  if (req.body && typeof req.body === 'object') {
    req.body = stripUnsafeKeys(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = stripUnsafeKeys(req.query);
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
