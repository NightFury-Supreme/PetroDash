const { WebSocketServer } = require('ws');
const { consumeCacheKey } = require('../../lib/redis');
const { parsePositiveIntEnv } = require('../../lib/sseRegistry');
const { parseAllowedOrigins, isOriginAllowed } = require('../../bootstrap/cors');
const { resolveTrustProxy } = require('../../lib/env');
const { resolveSocketIp } = require('../../utils/clientInfo');
const { resolveManagedServer } = require('./server.runtime.helpers');
const { enableWsHub, attachClient, detachClient, shutdownAllHubs } = require('./server.wsHub');
const { handleClientMessage } = require('./server.wsHandlers');
const { isStaffOrAdmin } = require('../../lib/roles');

const WS_PATH_REGEX = /^\/api\/(admin\/)?servers\/(srv_[a-zA-Z0-9_-]+)\/ws$/;
const TICKET_REGEX = /^[a-zA-Z0-9_-]{16,64}$/;
const WS_MAX_PER_USER = parsePositiveIntEnv(process.env.WS_MAX_PER_USER, 5);
const WS_MAX_PER_SERVER = parsePositiveIntEnv(process.env.WS_MAX_PER_SERVER, 20);
const WS_MAX_GLOBAL = parsePositiveIntEnv(process.env.WS_MAX_GLOBAL, 500);

function rejectUpgrade(socket, status, message) {
  socket.write(`HTTP/1.1 ${status} ${message}\r\nConnection: close\r\nContent-Type: text/plain\r\n\r\n${message}`);
  socket.destroy();
}

function extractUser(cachedUser) {
  if (!cachedUser) return null;
  if (typeof cachedUser === 'object') {
    const userId = cachedUser.publicId || cachedUser.sub || cachedUser.userId || cachedUser.id || null;
    if (!userId) return null;
    return {
      userId,
      role: cachedUser.role || 'user',
      username: cachedUser.username || 'unknown',
    };
  }
  return { userId: String(cachedUser), role: 'user', username: 'unknown' };
}

function incrementMap(map, key) {
  map.set(key, (map.get(key) || 0) + 1);
}

function decrementMap(map, key) {
  const next = (map.get(key) || 0) - 1;
  if (next <= 0) map.delete(key);
  else map.set(key, next);
}

function attachServerWsProxy(httpServer, allowedOrigin, options = {}) {
  enableWsHub();
  const allowedOrigins = parseAllowedOrigins(allowedOrigin);
  const trustProxy = options.trustProxy !== undefined
    ? options.trustProxy
    : resolveTrustProxy(process.env.TRUST_PROXY);
  const maxPerUser = parsePositiveIntEnv(options.maxPerUser, WS_MAX_PER_USER);
  const maxPerServer = parsePositiveIntEnv(options.maxPerServer, WS_MAX_PER_SERVER);
  const maxGlobal = parsePositiveIntEnv(options.maxGlobal, WS_MAX_GLOBAL);
  const activeByUser = new Map();
  const activeByServer = new Map();
  let totalActive = 0;

  const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 });

  const canAcquireSlot = (userId, serverId) => {
    if (totalActive >= maxGlobal) return false;
    if ((activeByUser.get(userId) || 0) >= maxPerUser) return false;
    if ((activeByServer.get(serverId) || 0) >= maxPerServer) return false;
    return true;
  };

  const reserveSlot = (userId, serverId) => {
    if (!canAcquireSlot(userId, serverId)) return null;
    totalActive += 1;
    incrementMap(activeByUser, userId);
    incrementMap(activeByServer, serverId);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      totalActive = Math.max(0, totalActive - 1);
      decrementMap(activeByUser, userId);
      decrementMap(activeByServer, serverId);
    };
  };

  const onUpgrade = async (req, socket, head) => {
    let releaseSlot = null;
    try {
      let url;
      try {
        url = new URL(req.url || '/', 'http://127.0.0.1');
      } catch {
        return rejectUpgrade(socket, 400, 'Bad Request');
      }

      const match = WS_PATH_REGEX.exec(url.pathname);
      if (!match) {
        socket.destroy();
        return;
      }

      const isAdmin = Boolean(match[1]);
      const serverId = match[2];

      if (!isOriginAllowed(req.headers.origin, req, allowedOrigins)) {
        return rejectUpgrade(socket, 403, 'Forbidden');
      }

      const ticket = (url.searchParams.get('ticket') || '').trim();
      if (!TICKET_REGEX.test(ticket)) {
        return rejectUpgrade(socket, 401, 'Unauthorized');
      }

      const cachedUser = await consumeCacheKey(`stream:ticket:${ticket}`);
      if (!cachedUser) {
        return rejectUpgrade(socket, 401, 'Unauthorized');
      }
      if (typeof cachedUser === 'object') {
        if (cachedUser.purpose && cachedUser.purpose !== 'ws') {
          return rejectUpgrade(socket, 401, 'Unauthorized');
        }
        if (cachedUser.serverId && cachedUser.serverId !== serverId) {
          return rejectUpgrade(socket, 403, 'Forbidden');
        }
      }

      const user = extractUser(cachedUser);
      if (!user) {
        return rejectUpgrade(socket, 401, 'Unauthorized');
      }
      if (isAdmin && !isStaffOrAdmin(user.role)) {
        return rejectUpgrade(socket, 403, 'Forbidden');
      }

      releaseSlot = reserveSlot(user.userId, serverId);
      if (!releaseSlot) {
        return rejectUpgrade(socket, 429, 'Too Many Requests');
      }

      let resolved;
      try {
        resolved = await resolveManagedServer({ userId: user.userId, serverId, isAdmin, actorRole: user.role, allowSuspended: isAdmin });
      } catch (err) {
        releaseSlot();
        releaseSlot = null;
        const code = err?.statusCode || 503;
        const msg = code === 404 ? 'Not Found' : code === 403 ? 'Forbidden' : 'Service Unavailable';
        return rejectUpgrade(socket, code, msg);
      }

      const isSuspended = Boolean(resolved.server.status === 'suspended' || resolved.server.suspended === true);
      const reqMeta = {
        ip: resolveSocketIp(req, trustProxy),
        userAgent: req.headers['user-agent'] || null,
      };
      if (socket.destroyed) {
        releaseSlot();
        releaseSlot = null;
        return;
      }
      const slotCleanup = releaseSlot;
      releaseSlot = null;
      socket.once('close', slotCleanup);

      try {
        wss.handleUpgrade(req, socket, head, (ws) => {
          if (socket.destroyed && ws.readyState !== 1) {
            slotCleanup();
            return;
          }
          const client = {
            ws,
            userId: user.userId,
            email: resolved.caller?.email || null,
            role: user.role,
            username: user.username,
            isAdmin,
            access: resolved.access,
            serverId: resolved.server.publicId,
            serverName: resolved.server.name,
            ownerId: resolved.server.owner?.publicId || null,
            ownerRole: resolved.server.owner?.role || 'user',
            isSuspended,
          };
          const hub = attachClient(resolved.server.publicId, resolved.identifier, client);
          const onDisconnect = () => {
            slotCleanup();
            detachClient(hub, client);
          };
          ws.on('message', (raw) => void handleClientMessage(hub, client, raw, reqMeta));
          ws.on('close', onDisconnect);
          ws.on('error', onDisconnect);
        });
      } catch (upgradeErr) {
        slotCleanup();
        throw upgradeErr;
      }
    } catch (err) {
      if (releaseSlot) releaseSlot();
      process.stderr.write(`[WsProxy] upgrade failed: ${err?.message || err}\n`);
      if (!socket.destroyed) {
        rejectUpgrade(socket, 500, 'Internal Server Error');
      }
    }
  };

  httpServer.on('upgrade', onUpgrade);

  return {
    getStats: () => ({ totalActive, userCount: activeByUser.size, serverCount: activeByServer.size, maxPerUser, maxPerServer, maxGlobal }),
    close: () => {
      httpServer.off('upgrade', onUpgrade);
      shutdownAllHubs();
      wss.close();
    },
  };
}

module.exports = { attachServerWsProxy };
