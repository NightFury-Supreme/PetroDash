const statusService = require('./status.service');
const { subscribeChannel } = require('../../lib/redis');
const { setPublicCache } = require('../../utils/controllerHelpers');
const {
  writeSseHeaders,
  writeSseEvent,
  registerSseStream,
  isSseDraining,
  parsePositiveIntEnv,
} = require('../../lib/sseRegistry');
const AppError = require('../../utils/AppError');

const MAX_STATUS_STREAMS_PER_IP = parsePositiveIntEnv(process.env.SSE_STATUS_MAX_PER_IP, 5);
const MAX_STATUS_STREAMS_GLOBAL = parsePositiveIntEnv(process.env.SSE_STATUS_MAX_GLOBAL, 500);
const activeByIp = new Map();
let totalActive = 0;

function acquireStatusSlot(ip) {
  if (isSseDraining() || totalActive >= MAX_STATUS_STREAMS_GLOBAL) return false;
  const current = activeByIp.get(ip) || 0;
  if (current >= MAX_STATUS_STREAMS_PER_IP) return false;
  activeByIp.set(ip, current + 1);
  totalActive += 1;
  return true;
}

function releaseStatusSlot(ip) {
  totalActive = Math.max(0, totalActive - 1);
  const current = activeByIp.get(ip) || 0;
  if (current <= 1) activeByIp.delete(ip);
  else activeByIp.set(ip, current - 1);
}

class StatusController {
  async getSystemStatus(_req, res, next) {
    try {
      const result = await statusService.getSystemStatus();
      setPublicCache(res, 30, 60);
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  }

  async streamStatus(req, res, next) {
    const clientIp = req.ip || 'unknown';
    if (!acquireStatusSlot(clientIp)) {
      return next(AppError.tooManyRequests('Too many active status streams', 'ERR_RATE_LIMIT'));
    }

    let closed = false;
    let unsubscribe = null;
    let unregisterStream = null;
    let slotReleased = false;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (unregisterStream) {
        const unreg = unregisterStream;
        unregisterStream = null;
        unreg();
      }
      if (!slotReleased) {
        slotReleased = true;
        releaseStatusSlot(clientIp);
      }
      const unsub = unsubscribe;
      unsubscribe = null;
      if (typeof unsub === 'function') {
        Promise.resolve(unsub()).catch((unsubErr) => {
          process.stderr.write(`[StatusStream] unsubscribe failed: ${unsubErr?.message || unsubErr}\n`);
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
      const initialStatus = await statusService.getSystemStatus();
      if (closed || isSseDraining()) {
        cleanup();
        return;
      }

      writeSseHeaders(res);
      unregisterStream = registerSseStream(res, cleanup);
      writeSseEvent(res, { type: 'STATUS_SNAPSHOT', data: initialStatus });

      const subUnsubscribe = await subscribeChannel('system:status', (payload) => {
        if (closed || res.writableEnded || res.destroyed) return;
        writeSseEvent(res, payload);
      });

      if (closed || isSseDraining()) {
        if (typeof subUnsubscribe === 'function') {
          Promise.resolve(subUnsubscribe()).catch((unsubErr) => {
            process.stderr.write(`[StatusStream] late unsubscribe failed: ${unsubErr?.message || unsubErr}\n`);
          });
        }
        cleanup();
        return;
      }
      unsubscribe = subUnsubscribe;
    } catch (error) {
      cleanup();
      if (res.headersSent) {
        process.stderr.write(`[StatusStream] stream failed after headers sent: ${error?.message || error}\n`);
        return;
      }
      return next(error);
    }
  }
}

module.exports = new StatusController();
module.exports._getStatusStreamStats = () => ({ totalActive, ipCount: activeByIp.size, maxPerIp: MAX_STATUS_STREAMS_PER_IP, maxGlobal: MAX_STATUS_STREAMS_GLOBAL });
