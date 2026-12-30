const { getCacheMany } = require('./redis');

const HEARTBEAT_INTERVAL_MS = 15000;
const activeStreams = new Set();
let heartbeatTimer = null;
let draining = false;

function writeSseHeaders(res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (res.flushHeaders) res.flushHeaders();
}

function writeSseEvent(res, payload) {
  if (res.writableEnded || res.destroyed) return false;
  const dataStr = typeof payload === 'string' ? payload : JSON.stringify(payload);
  res.write(`data: ${dataStr}\n\n`);
  if (res.flush) res.flush();
  return true;
}

function runHeartbeatTick() {
  for (const entry of [...activeStreams]) {
    const { res, cleanup } = entry;
    if (res.writableEnded || res.destroyed) {
      cleanup();
      continue;
    }
    try {
      res.write(': ping\n\n');
      if (res.flush) res.flush();
    } catch {
      cleanup();
    }
  }
}

function ensureHeartbeatTimer() {
  if (heartbeatTimer || activeStreams.size === 0) return;
  heartbeatTimer = setInterval(runHeartbeatTick, HEARTBEAT_INTERVAL_MS);
  if (heartbeatTimer.unref) heartbeatTimer.unref();
}

function stopHeartbeatIfIdle() {
  if (activeStreams.size > 0 || !heartbeatTimer) return;
  clearInterval(heartbeatTimer);
  heartbeatTimer = null;
}

function registerSseStream(res, cleanup) {
  const entry = { res, cleanup };
  activeStreams.add(entry);
  ensureHeartbeatTimer();
  return () => {
    activeStreams.delete(entry);
    stopHeartbeatIfIdle();
  };
}

function drainAllSseStreams() {
  draining = true;
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  const snapshot = [...activeStreams];
  activeStreams.clear();
  for (const entry of snapshot) {
    try {
      entry.cleanup();
    } catch (err) {
      process.stderr.write(`[SseRegistry] cleanup failed: ${err?.message || err}\n`);
    }
  }
}

function isSseDraining() {
  return draining;
}

function getActiveSseCount() {
  return activeStreams.size;
}

function setSseDraining(value) {
  draining = Boolean(value);
}

function parsePositiveIntEnv(raw, fallback) {
  const num = Number(raw);
  return Number.isFinite(num) && num >= 1 ? Math.floor(num) : fallback;
}

async function isSessionOrUserRevoked(userId, sessionId) {
  const keys = [];
  if (sessionId) keys.push(`session:valid:${sessionId}`);
  if (userId) keys.push(`user:auth:${userId}`);
  if (keys.length === 0) return false;
  const values = await getCacheMany(keys);
  let idx = 0;
  const valid = sessionId ? values[idx++] : undefined;
  const userCache = userId ? values[idx] : undefined;
  if (sessionId) {
    if (valid === false) return true;
    if (
      userCache?._id &&
      valid &&
      typeof valid === 'object' &&
      valid.userId &&
      String(valid.userId) !== String(userCache._id)
    ) {
      return true;
    }
  }
  if (userCache?.ban?.isBanned && (!userCache.ban.until || new Date(userCache.ban.until) > new Date())) {
    return true;
  }
  return false;
}

module.exports = {
  writeSseHeaders,
  writeSseEvent,
  registerSseStream,
  drainAllSseStreams,
  isSseDraining,
  setSseDraining,
  getActiveSseCount,
  isSessionOrUserRevoked,
  parsePositiveIntEnv,
};
