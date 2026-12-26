const dotenv = require('dotenv');
dotenv.config();

const express = require('express');
const compression = require('compression');
const passport = require('passport');
const mongoose = require('mongoose');
const { createRateLimiter } = require('./middleware/rateLimit');
const {
  securityHeaders,
  sanitizeInput,
  securityLogging,
} = require('./middleware/security');
const { sanitize } = require('./middleware/sanitize');
const { auditAuto } = require('./middleware/auditAuto');
const { _flushAuditQueue } = require('./middleware/audit');
const requestIdMiddleware = require('./middleware/requestId');
const errorHandler = require('./middleware/errorHandler');
const { connectToDatabase } = require('./lib/mongo');
const { validateEnv } = require('./lib/env');
const { closeRedis } = require('./lib/redis');
const { ensureShopPresets } = require('./lib/shopPresets');
const { resolveAllowedOrigin, createCorsMiddleware } = require('./bootstrap/cors');
const { mountCdn } = require('./bootstrap/cdn');
const { mountRoutes } = require('./bootstrap/routes');

function isWebhookPath(req) {
  const pathOnly = String(req.originalUrl || req.url || '').split('?')[0].replace(/\/+$/, '');
  return pathOnly === '/api/paypal/webhook';
}

const app = express();
app.set('trust proxy', 1);

app.use(requestIdMiddleware);
app.use(securityHeaders());
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      if (isWebhookPath(req)) {
        req.rawBody = Buffer.from(buf);
      }
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(
  compression({
    filter: (req, res) => {
      if (req.headers.accept && req.headers.accept.includes('text/event-stream')) {
        return false;
      }
      if (req.url && req.url.includes('/stream')) {
        return false;
      }
      return compression.filter(req, res);
    },
  })
);
app.use(sanitizeInput);
app.use(securityLogging);
app.use(sanitize);
app.use(auditAuto());
app.use(passport.initialize());

const allowedOrigin = resolveAllowedOrigin();
app.use(createCorsMiddleware(allowedOrigin));

const API_RATE_MAX = Number(process.env.API_RATE_MAX || 500);
const API_RATE_WINDOW_MS = Number(process.env.API_RATE_WINDOW_MS || 15 * 60 * 1000);
app.use('/api', createRateLimiter(API_RATE_MAX, API_RATE_WINDOW_MS, { prefix: 'rl:api:' }));

const CDN_RATE_MAX = Number(process.env.CDN_RATE_MAX || 600);
const CDN_RATE_WINDOW_MS = Number(process.env.CDN_RATE_WINDOW_MS || 15 * 60 * 1000);
const cdnRateLimiter = createRateLimiter(CDN_RATE_MAX, CDN_RATE_WINDOW_MS, { prefix: 'rl:cdn:' });
mountCdn(app, cdnRateLimiter, allowedOrigin);

mountRoutes(app);
app.use(errorHandler);

const port = process.env.PORT || 4000;

try {
  validateEnv();
} catch (envErr) {
  process.stderr.write(`FATAL: ${envErr.message}\n`);
  process.exit(1);
}

connectToDatabase()
  .then(() => {
    ensureShopPresets().catch((err) => {
      process.stderr.write(`[Startup] ensureShopPresets failed: ${err.message}\n`);
    });
    const { ensureDefaultAvatar } = require('./services/avatarService');
    ensureDefaultAvatar().catch((err) => {
      process.stderr.write(`[Startup] ensureDefaultAvatar failed: ${err.message}\n`);
    });
    const { startPingWorker } = require('./services/pingWorker');
    startPingWorker();
    const { startBackgroundJobs } = require('./jobs');
    startBackgroundJobs();

    const { attachServerWsProxy } = require('./modules/server/server.wsProxy');
    const server = app.listen(port, () => {
      process.stdout.write(
        `[PteroDash] Server running on port ${port} (${process.env.NODE_ENV || 'development'})\n`
      );
    });
    const wsProxy = attachServerWsProxy(server, allowedOrigin);

    const gracefulShutdown = () => {
      wsProxy.close();
      server.close(async () => {
        try {
          await _flushAuditQueue();
          await mongoose.connection.close(false);
          await closeRedis();
        } catch (shutdownErr) {
          process.stderr.write(`[Shutdown] Error: ${shutdownErr.message}\n`);
        }
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 10000).unref();
    };

    process.on('SIGTERM', gracefulShutdown);
    process.on('SIGINT', gracefulShutdown);
  })
  .catch((err) => {
    process.stderr.write(`FATAL: ${err.message}\n`);
    process.exit(1);
  });
