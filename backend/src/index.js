const dotenv = require('dotenv');
dotenv.config();

const express = require('express');
const compression = require('compression');
const passport = require('passport');
const mongoose = require('mongoose');
const {
  createRateLimiter,
  apiKeyGenerator,
  shouldSkipGlobalApiLimiter,
} = require('./middleware/rateLimit');
const {
  securityHeaders,
  sanitizeInput,
  securityLogging,
  isWebhookRequest,
} = require('./middleware/security');
const { auditAuto } = require('./middleware/auditAuto');
const { _flushAuditQueue, stopAuditFlush } = require('./middleware/audit');
const { drainAllSseStreams } = require('./lib/sseRegistry');
const requestIdMiddleware = require('./middleware/requestId');
const errorHandler = require('./middleware/errorHandler');
const { connectToDatabase } = require('./lib/mongo');
const { validateEnv, resolveTrustProxy } = require('./lib/env');
const { closeRedis } = require('./lib/redis');
const { ensureShopPresets } = require('./lib/shopPresets');
const { resolveAllowedOrigin, createCorsMiddleware } = require('./bootstrap/cors');
const { mountCdn } = require('./bootstrap/cdn');
const { mountRoutes } = require('./bootstrap/routes');

const app = express();
let trustProxy = 1;
try {
  trustProxy = resolveTrustProxy(process.env.TRUST_PROXY);
} catch (proxyErr) {
  process.stderr.write(`FATAL: ${proxyErr.message}\n`);
  process.exit(1);
}
app.set('trust proxy', trustProxy);

app.use(requestIdMiddleware);
app.use(securityHeaders());
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      if (isWebhookRequest(req)) {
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
app.use(auditAuto());
app.use(passport.initialize());

const allowedOrigin = resolveAllowedOrigin();
app.use(createCorsMiddleware(allowedOrigin));

const API_RATE_MAX = Number(process.env.API_RATE_MAX || 500);
const API_RATE_WINDOW_MS = Number(process.env.API_RATE_WINDOW_MS || 15 * 60 * 1000);
app.use(
  '/api',
  createRateLimiter(API_RATE_MAX, API_RATE_WINDOW_MS, {
    prefix: 'rl:api:',
    keyGenerator: apiKeyGenerator,
    skip: shouldSkipGlobalApiLimiter,
  })
);

mountCdn(app, allowedOrigin);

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
    const { startPingWorker, stopPingWorker } = require('./services/pingWorker');
    startPingWorker();
    const { startBackgroundJobs, stopBackgroundJobs } = require('./jobs');
    startBackgroundJobs();

    const { attachServerWsProxy } = require('./modules/server/server.wsProxy');
    const server = app.listen(port, () => {
      process.stdout.write(
        `[PteroDash] Server running on port ${port} (${process.env.NODE_ENV || 'development'})\n`
      );
    });
    const wsProxy = attachServerWsProxy(server, allowedOrigin, { trustProxy });

    let shuttingDown = false;
    const gracefulShutdown = () => {
      if (shuttingDown) return;
      shuttingDown = true;
      stopBackgroundJobs();
      stopPingWorker();
      stopAuditFlush();
      drainAllSseStreams();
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
      if (typeof server.closeIdleConnections === 'function') {
        server.closeIdleConnections();
      }
      setTimeout(() => process.exit(1), 10000).unref();
    };

    process.on('SIGTERM', gracefulShutdown);
    process.on('SIGINT', gracefulShutdown);
  })
  .catch((err) => {
    process.stderr.write(`FATAL: ${err.message}\n`);
    process.exit(1);
  });
