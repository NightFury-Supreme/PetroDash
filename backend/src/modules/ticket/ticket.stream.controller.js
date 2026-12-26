const Ticket = require('../../models/Ticket');
const User = require('../../models/User');
const { subscribeChannel, getCache } = require('../../lib/redis');
const { isValidEntityId, buildIdFilter } = require('../../utils/publicId');
const { extractUserId } = require('../../utils/controllerHelpers');
const AppError = require('../../utils/AppError');

const MAX_CONNECTIONS_PER_USER = 5;
const SESSION_CHECK_INTERVAL_MS = 30000;
const activeStreamsByUser = new Map();

function trackConnection(userId) {
  const count = activeStreamsByUser.get(userId) || 0;
  if (count >= MAX_CONNECTIONS_PER_USER) return false;
  activeStreamsByUser.set(userId, count + 1);
  return true;
}

function releaseConnection(userId) {
  const count = activeStreamsByUser.get(userId) || 0;
  if (count <= 1) activeStreamsByUser.delete(userId);
  else activeStreamsByUser.set(userId, count - 1);
}

class TicketStreamController {
  async streamTicketEvents(req, res, next) {
    let trackedUserId = null;
    try {
      const userId = extractUserId(req);
      if (!userId) return next(AppError.unauthorized('Authentication required', 'ERR_UNAUTHORIZED'));

      const ticketId = req.params.id;
      if (!isValidEntityId(ticketId, 'ticket')) {
        return next(AppError.badRequest('Invalid ticket ID format', 'ERR_INVALID_ID'));
      }

      const [t, userDoc] = await Promise.all([
        Ticket.findOne(buildIdFilter(ticketId)).select('publicId user status priority deletedByUser').lean(),
        User.findOne(buildIdFilter(userId)).select('_id').lean(),
      ]);
      if (!t) return next(AppError.notFound('Ticket not found', 'ERR_TICKET_NOT_FOUND'));

      const isOwner = Boolean(userDoc && String(t.user) === String(userDoc._id));
      const isAdmin = req.user?.role === 'admin';
      if (!isOwner && !isAdmin) return next(AppError.forbidden('Forbidden', 'ERR_TICKET_FORBIDDEN'));
      if (t.deletedByUser && !isAdmin) return next(AppError.forbidden('Ticket is deleted', 'ERR_TICKET_DELETED'));

      if (!trackConnection(userId)) {
        return next(AppError.tooManyRequests('Too many active ticket streams', 'ERR_RATE_LIMIT'));
      }
      trackedUserId = userId;

      const publicTicketId = t.publicId;
      const sessionId = req.user?.sessionId || null;
      let closed = false;

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      if (res.flushHeaders) res.flushHeaders();

      res.write(`data: ${JSON.stringify({ type: 'CONNECTED', ticketId: publicTicketId, status: t.status, priority: t.priority })}\n\n`);
      if (res.flush) res.flush();

      const unsubscribe = await subscribeChannel(`ticket:${publicTicketId}`, (payload) => {
        if (closed) return;
        const dataStr = typeof payload === 'string' ? payload : JSON.stringify(payload);
        res.write(`data: ${dataStr}\n\n`);
        if (res.flush) res.flush();
      });

      const pingInterval = setInterval(() => {
        if (closed) return;
        res.write(': ping\n\n');
        if (res.flush) res.flush();
      }, 15000);

      const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(pingInterval);
        clearInterval(sessionCheckInterval);
        if (trackedUserId) releaseConnection(trackedUserId);
        trackedUserId = null;
        if (typeof unsubscribe === 'function') {
          Promise.resolve(unsubscribe()).catch((unsubErr) => {
            process.stderr.write(`[TicketStream] unsubscribe failed: ${unsubErr.message}\n`);
          });
        }
        if (!res.writableEnded) res.end();
      };

      const sessionCheckInterval = setInterval(async () => {
        if (closed) return;
        try {
          if (sessionId) {
            const valid = await getCache(`session:valid:${sessionId}`);
            if (valid === false) {
              cleanup();
              return;
            }
          }
          const userCache = await getCache(`user:auth:${userId}`);
          if (userCache?.ban?.isBanned && (!userCache.ban.until || new Date(userCache.ban.until) > new Date())) {
            cleanup();
          }
        } catch (checkErr) {
          process.stderr.write(`[TicketStream] session check failed: ${checkErr.message}\n`);
        }
      }, SESSION_CHECK_INTERVAL_MS);

      req.on('close', cleanup);
    } catch (error) {
      if (trackedUserId) releaseConnection(trackedUserId);
      next(error);
    }
  }
}

module.exports = new TicketStreamController();
