const { subscribeChannel } = require('../../lib/redis');
const {
  writeSseHeaders,
  writeSseEvent,
  registerSseStream,
  isSseDraining,
  isSessionOrUserRevoked,
  parsePositiveIntEnv,
} = require('../../lib/sseRegistry');
const { extractUserId } = require('../../utils/controllerHelpers');
const AppError = require('../../utils/AppError');

const MAX_SERVER_STREAMS_PER_USER = parsePositiveIntEnv(process.env.SSE_SERVER_MAX_PER_USER, 5);
const MAX_SERVER_STREAMS_GLOBAL = parsePositiveIntEnv(process.env.SSE_SERVER_MAX_GLOBAL, 500);
const SESSION_CHECK_INTERVAL_MS = 30000;
const activeStreamsByUser = new Map();
let totalActiveStreams = 0;

function acquireServerStreamSlot(userId) {
  if (isSseDraining() || totalActiveStreams >= MAX_SERVER_STREAMS_GLOBAL) return false;
  const count = activeStreamsByUser.get(userId) || 0;
  if (count >= MAX_SERVER_STREAMS_PER_USER) return false;
  activeStreamsByUser.set(userId, count + 1);
  totalActiveStreams += 1;
  return true;
}

function releaseServerStreamSlot(userId) {
  totalActiveStreams = Math.max(0, totalActiveStreams - 1);
  const count = activeStreamsByUser.get(userId) || 0;
  if (count <= 1) activeStreamsByUser.delete(userId);
  else activeStreamsByUser.set(userId, count - 1);
}

async function streamServerEvents(req, res, next) {
  const userId = extractUserId(req);
  if (!userId) return next(AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED'));

  if (!acquireServerStreamSlot(userId)) {
    return next(AppError.tooManyRequests('Too many active server streams', 'ERR_RATE_LIMIT'));
  }

  const sessionId = req.user?.sessionId || null;
  let closed = false;
  let unsubscribe = null;
  let unregisterStream = null;
  let sessionCheckInterval = null;
  let slotReleased = false;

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
    if (!slotReleased) {
      slotReleased = true;
      releaseServerStreamSlot(userId);
    }
    const unsub = unsubscribe;
    unsubscribe = null;
    if (typeof unsub === 'function') {
      Promise.resolve(unsub()).catch((unsubErr) => {
        process.stderr.write(`[ServerStream] unsubscribe failed: ${unsubErr?.message || unsubErr}\n`);
      });
    }
    req.removeListener('close', cleanup);
    res.removeListener('close', cleanup);
    res.removeListener('error', cleanup);
    if (res.headersSent && !res.writableEnded && !res.destroyed) {
      res.end();
    }
  };

  req.on('close', cleanup);
  res.on('close', cleanup);
  res.on('error', cleanup);

  try {
    if (isSseDraining()) {
      cleanup();
      return;
    }

    writeSseHeaders(res);
    unregisterStream = registerSseStream(res, cleanup);
    writeSseEvent(res, { type: 'CONNECTED' });

    const subUnsubscribe = await subscribeChannel(`user:${userId}:servers`, (payload) => {
      if (closed || res.writableEnded || res.destroyed) return;
      writeSseEvent(res, payload);
    });

    if (closed || isSseDraining()) {
      if (typeof subUnsubscribe === 'function') {
        Promise.resolve(subUnsubscribe()).catch((unsubErr) => {
          process.stderr.write(`[ServerStream] late unsubscribe failed: ${unsubErr?.message || unsubErr}\n`);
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
        process.stderr.write(`[ServerStream] session check failed: ${checkErr?.message || checkErr}\n`);
      }
    }, SESSION_CHECK_INTERVAL_MS);
    if (sessionCheckInterval.unref) sessionCheckInterval.unref();
  } catch (error) {
    cleanup();
    if (res.headersSent) {
      process.stderr.write(`[ServerStream] stream failed after headers sent: ${error?.message || error}\n`);
      return;
    }
    return next(error);
  }
}

module.exports = {
  streamServerEvents,
  _getServerStreamStats: () => ({
    totalActive: totalActiveStreams,
    userCount: activeStreamsByUser.size,
    maxPerUser: MAX_SERVER_STREAMS_PER_USER,
    maxGlobal: MAX_SERVER_STREAMS_GLOBAL,
  }),
};
