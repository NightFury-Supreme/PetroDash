const { WebSocketServer } = require('ws');
const { consumeCacheKey } = require('../../lib/redis');
const { parseAllowedOrigins, isOriginAllowed } = require('../../bootstrap/cors');
const { resolveManagedServer } = require('./server.runtime.helpers');
const { attachClient, detachClient, shutdownAllHubs } = require('./server.wsHub');
const { handleClientMessage } = require('./server.wsHandlers');

const WS_PATH_REGEX = /^\/api\/(admin\/)?servers\/(srv_[a-zA-Z0-9_-]+)\/ws$/;
const TICKET_REGEX = /^[a-zA-Z0-9_-]{16,64}$/;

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

function attachServerWsProxy(httpServer, allowedOrigin) {
  const allowedOrigins = parseAllowedOrigins(allowedOrigin);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 });

  const onUpgrade = async (req, socket, head) => {
    let url;
    try {
      url = new URL(req.url || '/', 'http://127.0.0.1');
    } catch {
      return rejectUpgrade(socket, 400, 'Bad Request');
    }

    const match = WS_PATH_REGEX.exec(url.pathname);
    if (!match) return;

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
    if (isAdmin && user.role !== 'admin') {
      return rejectUpgrade(socket, 403, 'Forbidden');
    }

    let resolved;
    try {
      resolved = await resolveManagedServer({ userId: user.userId, serverId, isAdmin, allowSuspended: isAdmin });
    } catch (err) {
      const code = err?.statusCode || 503;
      const msg = code === 404 ? 'Not Found' : code === 403 ? 'Forbidden' : 'Service Unavailable';
      return rejectUpgrade(socket, code, msg);
    }

    const isSuspended = Boolean(resolved.server.status === 'suspended' || resolved.server.suspended === true);
    const reqMeta = {
      ip: req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || null,
      userAgent: req.headers['user-agent'] || null,
    };

    wss.handleUpgrade(req, socket, head, (ws) => {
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
        isSuspended,
      };
      const hub = attachClient(resolved.server.publicId, resolved.identifier, client);
      ws.on('message', (raw) => void handleClientMessage(hub, client, raw, reqMeta));
      ws.on('close', () => detachClient(hub, client));
      ws.on('error', () => detachClient(hub, client));
    });
  };

  httpServer.on('upgrade', onUpgrade);

  return {
    close: () => {
      httpServer.off('upgrade', onUpgrade);
      shutdownAllHubs();
      wss.close();
    },
  };
}

module.exports = { attachServerWsProxy };
