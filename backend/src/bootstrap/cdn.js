const fs = require('fs');
const path = require('path');
const express = require('express');
const rateLimit = require('express-rate-limit');
const AppError = require('../utils/AppError');
const { buildRateLimitOptions } = require('../middleware/rateLimit');

const ALLOWED_MEDIA_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  '.svg',
  '.avif',
]);

const DEFAULT_AVATAR_PATH = path.join(__dirname, '../../cdn/avatars/default.webp');
const CDN_ROOT_DIR = path.join(__dirname, '../../cdn');

function setCdnCorsHeaders(res, allowedOrigin) {
  res.header('Access-Control-Allow-Origin', allowedOrigin === '*' ? '*' : allowedOrigin);
  res.header('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
}

function sendCdnNotFoundOrDefaultAvatar(req, res, statusCode = 404) {
  if (req.path && req.path.startsWith('/avatars/') && fs.existsSync(DEFAULT_AVATAR_PATH)) {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    return res.sendFile(DEFAULT_AVATAR_PATH);
  }
  return res.status(statusCode).json({
    error: 'ERR_FILE_NOT_FOUND',
    message: 'The requested static asset was not found',
  });
}

function mountCdn(app, allowedOrigin) {
  const cdnRateMax = Number(process.env.CDN_RATE_MAX || 600);
  const cdnRateWindowMs = Number(process.env.CDN_RATE_WINDOW_MS || 15 * 60 * 1000);
  const cdnLimiter = rateLimit(buildRateLimitOptions(cdnRateMax, cdnRateWindowMs, { prefix: 'rl:cdn:' }));
  const staticMediaHandler = [
    (req, res, next) => {
      if (req.method === 'OPTIONS') {
        setCdnCorsHeaders(res, allowedOrigin);
        return res.sendStatus(204);
      }

      if (req.path.endsWith('/') || req.path === '') {
        return next(AppError.forbidden('Directory listing forbidden', 'ERR_FORBIDDEN'));
      }

      const ext = path.extname(req.path).toLowerCase();
      if (!ALLOWED_MEDIA_EXTENSIONS.has(ext)) {
        return next(AppError.forbidden('File type not allowed', 'ERR_UPLOAD_INVALID_IMAGE'));
      }

      setCdnCorsHeaders(res, allowedOrigin);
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
    sendCdnNotFoundOrDefaultAvatar(req, res, 404);
  });

  app.use('/cdn', cdnLimiter, (err, req, res, _next) => {
    sendCdnNotFoundOrDefaultAvatar(req, res, err.status || 404);
  });
}

module.exports = { mountCdn };
