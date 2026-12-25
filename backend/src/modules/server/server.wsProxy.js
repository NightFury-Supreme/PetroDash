const { WebSocketServer } = require('ws');
const { getCache, deleteCache, deleteCachePattern } = require('../../lib/redis');
const { parseAllowedOrigins, isOriginAllowed } = require('../../bootstrap/cors');
const { writeAudit } = require('../../middleware/audit');
const {
  assertValidCommand,
  assertValidSignal,
} = require('../../services/pteroClient/core');
const { resolveManagedServer } = require('./server.runtime.helpers');
const { formatCommandAudit } = require('./manage/manage.auditHelpers');
const {
  hasPermission,
  powerSignalPermission,
  getCachedSubusers,
  normalizeEmail,
} = require('./server.permissions');
const { setTransientPowerState } = require('./server.powerState');
const { attachClient, detachClient, sendUpstream, sendJson, shutdownAllHubs } = require('./server.wsHub');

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

async function refreshClientAccess(hub, client) {
  if (!client.access || client.access.role === 'owner' || client.access.role === 'admin') {
    return client.access;
  }
  const subusers = await getCachedSubusers(hub.identifier);
  const match = subusers.find(
    (entry) =>
      (client.access.subuserUuid && entry.uuid === client.access.subuserUuid) ||
      (client.email && normalizeEmail(entry.email) === normalizeEmail(client.email))
  );
  if (!match) {
    client.access = null;
    if (client.ws.readyState === 1) {
      client.ws.close(4003, 'access revoked');
    }
    return null;
  }
  client.access = {
    role: 'subuser',
    permissions: Array.isArray(match.permissions) ? match.permissions : [],
    subuserUuid: match.uuid || null,
  };
  return client.access;
}

async function handleClientMessage(hub, client, raw, reqMeta) {
  let msg = null;
  try {
    msg = JSON.parse(raw.toString());
  } catch {
    return;
  }
  if (!msg || typeof msg.event !== 'string') return;
  const args = Array.isArray(msg.args) ? msg.args : [];

  if (msg.event === 'send stats') {
    sendUpstream(hub, msg.event, [null]);
    return;
  }

  if (msg.event === 'send logs') {
    const access = await refreshClientAccess(hub, client);
    if (!hasPermission(access, 'control.console')) {
      sendJson(client.ws, 'proxy error', ['ERR_SUBUSER_FORBIDDEN']);
      return;
    }
    sendUpstream(hub, msg.event, [null]);
    return;
  }

  if (client.isSuspended) {
    sendJson(client.ws, 'proxy error', ['ERR_SERVER_SUSPENDED_ACTION']);
    return;
  }

  if (msg.event === 'send command') {
    const access = await refreshClientAccess(hub, client);
    if (!hasPermission(access, 'control.console')) {
      sendJson(client.ws, 'proxy error', ['ERR_SUBUSER_FORBIDDEN']);
      return;
    }
    let clean;
    try {
      clean = assertValidCommand(args[0]);
    } catch {
      sendJson(client.ws, 'proxy error', ['ERR_INVALID_COMMAND']);
      return;
    }
    if (sendUpstream(hub, 'send command', [clean])) {
      void writeAudit(client.userId, client.isAdmin ? 'admin.server.command' : 'server.command', 'server', client.serverId, {
        actorRole: client.role,
        actorUsername: client.username,
        serverId: client.serverId,
        serverName: client.serverName,
        source: 'dashboard',
        ...(client.isAdmin && client.ownerId ? { targetUserId: client.ownerId } : {}),
        command: formatCommandAudit(clean),
        commandLength: clean.length,
        ip: reqMeta.ip,
        userAgent: reqMeta.userAgent,
      });
      void deleteCachePattern('admin:logs:*');
      if (client.ownerId) void deleteCachePattern(`user:activity:${client.ownerId}:*`);
    }
    return;
  }

  if (msg.event === 'set state') {
    let signal;
    try {
      signal = assertValidSignal(args[0]);
    } catch {
      sendJson(client.ws, 'proxy error', ['ERR_INVALID_POWER_SIGNAL']);
      return;
    }
    const access = await refreshClientAccess(hub, client);
    if (!hasPermission(access, powerSignalPermission(signal))) {
      sendJson(client.ws, 'proxy error', ['ERR_SUBUSER_FORBIDDEN']);
      return;
    }
    if (sendUpstream(hub, 'set state', [signal])) {
      void setTransientPowerState(client.serverId, signal);
      void writeAudit(client.userId, client.isAdmin ? 'admin.server.power' : 'server.power', 'server', client.serverId, {
        actorRole: client.role,
        actorUsername: client.username,
        serverId: client.serverId,
        serverName: client.serverName,
        source: 'dashboard',
        ...(client.isAdmin && client.ownerId ? { targetUserId: client.ownerId } : {}),
        signal,
        ip: reqMeta.ip,
        userAgent: reqMeta.userAgent,
      });
      void deleteCachePattern('admin:logs:*');
      if (client.ownerId) void deleteCachePattern(`user:activity:${client.ownerId}:*`);
    }
  }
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

    const ticketKey = `stream:ticket:${ticket}`;
    const cachedUser = await getCache(ticketKey);
    if (!cachedUser) {
      return rejectUpgrade(socket, 401, 'Unauthorized');
    }
    await deleteCache(ticketKey);

    const user = extractUser(cachedUser);
    if (!user) {
      return rejectUpgrade(socket, 401, 'Unauthorized');
    }
    if (isAdmin && user.role !== 'admin') {
      return rejectUpgrade(socket, 403, 'Forbidden');
    }

    let resolved;
    try {
      resolved = await resolveManagedServer({
        userId: user.userId,
        serverId,
        isAdmin,
        allowSuspended: isAdmin,
      });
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
