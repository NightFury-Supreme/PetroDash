const Ticket = require('../../models/Ticket');
const User = require('../../models/User');
const { subscribeChannel } = require('../../lib/redis');
const {
  writeSseHeaders,
  writeSseEvent,
  registerSseStream,
  isSseDraining,
  isSessionOrUserRevoked,
  parsePositiveIntEnv,
} = require('../../lib/sseRegistry');
const { isValidEntityId, buildIdFilter } = require('../../utils/publicId');
const { extractUserId } = require('../../utils/controllerHelpers');
const { isStaffOrAdmin } = require('../../lib/roles');
const AppError = require('../../utils/AppError');

const MAX_CONNECTIONS_PER_USER = parsePositiveIntEnv(process.env.SSE_TICKET_MAX_PER_USER, 5);
const MAX_CONNECTIONS_GLOBAL = parsePositiveIntEnv(process.env.SSE_TICKET_MAX_GLOBAL, 500);
const SESSION_CHECK_INTERVAL_MS = 30000;
const activeStreamsByUser = new Map();
let totalActiveStreams = 0;

function trackConnection(userId) {
  if (isSseDraining() || totalActiveStreams >= MAX_CONNECTIONS_GLOBAL) return false;
  const count = activeStreamsByUser.get(userId) || 0;
  if (count >= MAX_CONNECTIONS_PER_USER) return false;
  activeStreamsByUser.set(userId, count + 1);
  totalActiveStreams += 1;
  return true;
}

function releaseConnection(userId) {
  totalActiveStreams = Math.max(0, totalActiveStreams - 1);
  const count = activeStreamsByUser.get(userId) || 0;
  if (count <= 1) activeStreamsByUser.delete(userId);
  else activeStreamsByUser.set(userId, count - 1);
}

class TicketStreamController {
  async streamTicketEvents(req, res, next) {
    let trackedUserId = null;
    let cleanupFn = null;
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
      if (req.destroyed || res.destroyed || res.writableEnded || isSseDraining()) return;

      const isOwner = Boolean(userDoc && String(t.user) === String(userDoc._id));
      const isAdmin = isStaffOrAdmin(req.user?.role);
      if (!isOwner && !isAdmin) return next(AppError.forbidden('Forbidden', 'ERR_TICKET_FORBIDDEN'));
      if (t.deletedByUser && !isAdmin) return next(AppError.forbidden('Ticket is deleted', 'ERR_TICKET_DELETED'));

      if (!trackConnection(userId)) {
        return next(AppError.tooManyRequests('Too many active ticket streams', 'ERR_RATE_LIMIT'));
      }
      trackedUserId = userId;

      const publicTicketId = t.publicId;
      const sessionId = req.user?.sessionId || null;
      let closed = false;
      let unsubscribe = null;
      let unregisterStream = null;
      let sessionCheckInterval = null;

      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (sessionCheckInterval) {
          clearInterval(sessionCheckInterval);
          sessionCheckInterval = null;
        }
        if (unregisterStream) {
          const unreg = unregisterStream;
          unregisterStream = null;
          unreg();
        }
        if (trackedUserId) {
          releaseConnection(trackedUserId);
          trackedUserId = null;
        }
        const fn = unsubscribe;
        unsubscribe = null;
        if (typeof fn === 'function') {
          Promise.resolve(fn()).catch((unsubErr) => {
            process.stderr.write(`[TicketStream] unsubscribe failed: ${unsubErr.message}\n`);
          });
        }
        req.removeListener('close', cleanup);
        res.removeListener('close', cleanup);
        res.removeListener('error', cleanup);
        if (res.headersSent && !res.writableEnded && !res.destroyed) res.end();
      };
      cleanupFn = cleanup;

      req.on('close', cleanup);
      res.on('close', cleanup);
      res.on('error', cleanup);

      writeSseHeaders(res);
      unregisterStream = registerSseStream(res, cleanup);
      writeSseEvent(res, { type: 'CONNECTED', ticketId: publicTicketId, status: t.status, priority: t.priority });

      const subUnsubscribe = await subscribeChannel(`ticket:${publicTicketId}`, (payload) => {
        if (closed || res.writableEnded || res.destroyed) return;
        writeSseEvent(res, payload);
      });

      if (closed || isSseDraining()) {
        if (typeof subUnsubscribe === 'function') {
          Promise.resolve(subUnsubscribe()).catch((unsubErr) => {
            process.stderr.write(`[TicketStream] late unsubscribe failed: ${unsubErr.message}\n`);
          });
        }
        cleanup();
        return;
      }
      unsubscribe = subUnsubscribe;

      sessionCheckInterval = setInterval(async () => {
        if (closed) return;
        try {
          if (await isSessionOrUserRevoked(userId, sessionId)) {
            cleanup();
          }
        } catch (checkErr) {
          process.stderr.write(`[TicketStream] session check failed: ${checkErr.message}\n`);
        }
      }, SESSION_CHECK_INTERVAL_MS);
      if (sessionCheckInterval.unref) sessionCheckInterval.unref();
    } catch (error) {
      if (cleanupFn) {
        cleanupFn();
      } else if (trackedUserId) {
        releaseConnection(trackedUserId);
      }
      if (res.headersSent) {
        process.stderr.write(`[TicketStream] stream failed after headers sent: ${error?.message || error}\n`);
        return;
      }
      next(error);
    }
  }
}

module.exports = new TicketStreamController();
module.exports._getTicketStreamStats = () => ({ totalActive: totalActiveStreams, userCount: activeStreamsByUser.size, maxPerUser: MAX_CONNECTIONS_PER_USER, maxGlobal: MAX_CONNECTIONS_GLOBAL });
