const express = require('express');
const { requireAuth, requireAdmin } = require('../../middleware/auth');
const { validateObjectId } = require('../../middleware/validateObjectId');
const { createRateLimiter } = require('../../middleware/rateLimit');
const { consumeCacheKey } = require('../../lib/redis');
const AppError = require('../../utils/AppError');
const serverController = require('./server.controller');
const serverRuntimeController = require('./server.runtime.controller');
const { createServerManageRouter } = require('./manage/manage.routes');

const router = express.Router();
const serverStreamLimiter = createRateLimiter(30, 60 * 1000, { prefix: 'rl:server:stream:' });

async function streamAuth(req, res, next) {
  const header = req.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return requireAuth(req, res, next);
  }

  const rawTicket = typeof req.query?.ticket === 'string' ? req.query.ticket.trim() : '';
  if (/^[a-zA-Z0-9_-]{16,64}$/.test(rawTicket)) {
    const ticketKey = `stream:ticket:${rawTicket}`;
    const cachedTicket = await consumeCacheKey(ticketKey);
    if (cachedTicket) {
      if (typeof cachedTicket === 'object') {
        if (cachedTicket.purpose && cachedTicket.purpose !== 'sse' && cachedTicket.purpose !== 'global') {
          return next(AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED'));
        }
        if (cachedTicket.serverId) {
          return next(AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED'));
        }
        req.user = cachedTicket;
      } else {
        req.user = { sub: cachedTicket, userId: cachedTicket };
      }
      return next();
    }
  }

  return next(AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED'));
}

router.get('/', requireAuth, serverController.listServers.bind(serverController));
router.get('/capabilities', requireAuth, serverRuntimeController.getCapabilities);
router.get('/usage', requireAuth, serverController.getUsage.bind(serverController));
router.get('/stream', serverStreamLimiter, streamAuth, serverController.streamEvents.bind(serverController));
router.post(
  '/stream/ticket',
  requireAuth,
  createRateLimiter(60, 60 * 1000, { prefix: 'rl:server:stream_ticket:' }),
  serverController.createStreamTicket.bind(serverController)
);

router.post(
  '/',
  requireAuth,
  createRateLimiter(5, 60 * 1000, { prefix: 'rl:server:create:' }),
  serverController.createServer.bind(serverController)
);

router.get(
  '/:id',
  requireAuth,
  validateObjectId('id'),
  serverController.getServer.bind(serverController)
);

router.get(
  '/:id/resources',
  requireAuth,
  validateObjectId('id'),
  createRateLimiter(60, 60 * 1000, { prefix: 'rl:server:resources:' }),
  serverRuntimeController.getResources
);

router.post(
  '/:id/power',
  requireAuth,
  validateObjectId('id'),
  createRateLimiter(20, 60 * 1000, { prefix: 'rl:server:power:' }),
  serverRuntimeController.sendPower
);

router.post(
  '/:id/command',
  requireAuth,
  validateObjectId('id'),
  createRateLimiter(30, 60 * 1000, { prefix: 'rl:server:command:' }),
  serverRuntimeController.sendCommand
);

router.get(
  '/:id/websocket',
  requireAuth,
  requireAdmin,
  validateObjectId('id'),
  createRateLimiter(20, 60 * 1000, { prefix: 'rl:server:ws:' }),
  serverRuntimeController.getWebsocket
);

router.patch(
  '/:id',
  requireAuth,
  validateObjectId('id'),
  createRateLimiter(20, 60 * 1000, { prefix: 'rl:server:update:' }),
  serverController.updateServer.bind(serverController)
);

router.delete(
  '/:id',
  requireAuth,
  validateObjectId('id'),
  createRateLimiter(10, 60 * 1000, { prefix: 'rl:server:delete:' }),
  serverController.deleteServer.bind(serverController)
);

router.post(
  '/:id/renew',
  requireAuth,
  validateObjectId('id'),
  createRateLimiter(10, 60 * 1000, { prefix: 'rl:server:renew:' }),
  serverController.renewServer.bind(serverController)
);

router.use(
  '/:id',
  requireAuth,
  validateObjectId('id', 'server'),
  createServerManageRouter({ isAdmin: false })
);

module.exports = router;
