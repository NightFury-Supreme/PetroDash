const fs = require('fs');
const path = require('path');
const express = require('express');
const rateLimit = require('express-rate-limit');
const AppError = require('../utils/AppError');
const { buildRateLimitOptions } = require('../middleware/rateLimit');
const { parseAllowedOrigins, isOriginAllowed } = require('./cors');

const ALLOWED_MEDIA_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  '.avif',
]);

const DEFAULT_AVATAR_PATH = path.join(__dirname, '../../cdn/avatars/default.webp');
const CDN_ROOT_DIR = path.join(__dirname, '../../cdn');
let defaultAvatarExists = false;

function setDefaultAvatarExists(exists) {
  defaultAvatarExists = Boolean(exists);
}

function refreshDefaultAvatarExists() {
  fs.promises.access(DEFAULT_AVATAR_PATH)
    .then(() => {
      defaultAvatarExists = true;
    })
    .catch(() => {
      defaultAvatarExists = false;
    });
}

function setCdnCorsHeaders(req, res, allowedOrigins) {
  const origin = req.headers.origin;
  if (origin && isOriginAllowed(origin, req, allowedOrigins)) {
    res.header('Access-Control-Allow-Origin', origin);
    res.vary('Origin');
  } else if (!origin && allowedOrigins.length > 0) {
    res.header('Access-Control-Allow-Origin', allowedOrigins[0]);
    res.vary('Origin');
  }
  res.header('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
}

function sendDefaultAvatarOrNotFound(req, res, statusCode = 404, code = 'ERR_FILE_NOT_FOUND', message = 'The requested static asset was not found') {
  if (statusCode === 404 && req.path && req.path.startsWith('/avatars/') && defaultAvatarExists) {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    return res.sendFile(DEFAULT_AVATAR_PATH, (err) => {
      if (err) {
        defaultAvatarExists = false;
        if (!res.headersSent) {
          res.status(404).json({ error: code, message });
        }
      }
    });
  }
  return res.status(statusCode).json({
    error: code,
    message,
  });
}

function mountCdn(app, allowedOrigin) {
  refreshDefaultAvatarExists();
  const allowedOrigins = parseAllowedOrigins(allowedOrigin);
  const cdnRateMax = Number(process.env.CDN_RATE_MAX || 600);
  const cdnRateWindowMs = Number(process.env.CDN_RATE_WINDOW_MS || 15 * 60 * 1000);
  const cdnLimiter = rateLimit(buildRateLimitOptions(cdnRateMax, cdnRateWindowMs, { prefix: 'rl:cdn:' }));
  const staticMediaHandler = [
    (req, res, next) => {
      if (req.method === 'OPTIONS') {
        if (req.headers.origin && !isOriginAllowed(req.headers.origin, req, allowedOrigins)) {
          return res.status(403).json({
            error: 'ERR_CORS_FORBIDDEN',
            message: 'Origin not allowed',
          });
        }
        setCdnCorsHeaders(req, res, allowedOrigins);
        return res.sendStatus(204);
      }

      if (req.path.endsWith('/') || req.path === '') {
        return next(AppError.forbidden('Directory listing forbidden', 'ERR_FORBIDDEN'));
      }

      const ext = path.extname(req.path).toLowerCase();
      if (!ALLOWED_MEDIA_EXTENSIONS.has(ext)) {
        return next(AppError.forbidden('File type not allowed', 'ERR_UPLOAD_INVALID_IMAGE'));
      }

      setCdnCorsHeaders(req, res, allowedOrigins);
      res.header('Cross-Origin-Resource-Policy', 'cross-origin');
      res.header('X-Content-Type-Options', 'nosniff');
      res.header(
        'Content-Security-Policy',
        "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'"
      );

      if (req.path.startsWith('/avatars/')) {
        res.header('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        res.header('Cache-Control', 'public, max-age=86400');
      }

      return next();
    },
    express.static(CDN_ROOT_DIR, {
      dotfiles: 'deny',
      index: false,
      fallthrough: false,
    }),
  ];

  app.use('/cdn', cdnLimiter, staticMediaHandler, (req, res) => {
    sendDefaultAvatarOrNotFound(req, res, 404);
  });

  app.use('/cdn', (err, req, res, _next) => {
    if (err && (err.code === 'ENOENT' || err.status === 404 || err.statusCode === 404)) {
      return sendDefaultAvatarOrNotFound(req, res, 404);
    }
    const status = err?.statusCode || err?.status || 500;
    const code = typeof err?.code === 'string' && err.code.startsWith('ERR_')
      ? err.code
      : (status === 403 ? 'ERR_FORBIDDEN' : 'ERR_INTERNAL_SERVER');
    const message = status >= 500 ? 'Internal server error' : (err?.message || 'Request failed');
    return res.status(status).json({ error: code, message });
  });
}

module.exports = { mountCdn, setDefaultAvatarExists };
