const { setCache } = require('../../lib/redis');
const { bumpActivityCacheVersions } = require('../../utils/cacheVersion');
const { writeAudit } = require('../../middleware/audit');
const { assertValidCommand, assertValidSignal } = require('../../services/pteroClient/core');
const { formatCommandAudit } = require('./manage/manage.auditHelpers');
const { hasPermission, powerSignalPermission, getCachedSubusers, normalizeEmail } = require('./server.permissions');
const { setTransientPowerState } = require('./server.powerState');
const {
  assertCanStartServer,
  chargeServerStartMinimum,
  refundStartMinimum,
  flushPendingUsage,
} = require('../billing/billing.lifecycle');
const Server = require('../../models/Server');
const { sendUpstream, sendJson } = require('./server.wsHub');
const { isAdminRole, isStaffOrAdmin } = require('../../lib/roles');

const WS_RATE_WINDOW_MS = 10000;
const WS_MAX_MESSAGES_PER_WINDOW = 30;
const WS_MAX_COMMANDS_PER_WINDOW = 10;
const WS_MAX_POWER_PER_WINDOW = 5;

function allowWsEvent(client, bucket, limit) {
  const now = Date.now();
  if (!client.rateWindows) client.rateWindows = {};
  const list = Array.isArray(client.rateWindows[bucket])
    ? client.rateWindows[bucket].filter((ts) => now - ts < WS_RATE_WINDOW_MS)
    : [];
  if (list.length >= limit) {
    client.rateWindows[bucket] = list;
    return false;
  }
  list.push(now);
  client.rateWindows[bucket] = list;
  return true;
}

async function invalidateActivityCaches(ownerId) {
  await bumpActivityCacheVersions(ownerId ? [ownerId] : []);
}

async function refreshClientAccess(hub, client) {
  if (!client.access || client.access.role === 'owner' || isStaffOrAdmin(client.access.role)) {
    return client.access;
  }
  const subusers = await getCachedSubusers(hub.identifier);
  if (subusers === null) {
    return client.access;
  }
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

async function loadFreshServer(serverId) {
  return Server.findOne({ publicId: serverId })
    .select('_id publicId name owner billing status suspended renewal locationId eggId limits')
    .populate('owner', 'publicId coins')
    .populate('locationId', 'hourlyRate')
    .populate('eggId', 'hourlyRate')
    .lean();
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

  if (!allowWsEvent(client, 'all', WS_MAX_MESSAGES_PER_WINDOW)) {
    sendJson(client.ws, 'proxy error', ['ERR_RATE_LIMIT']);
    return;
  }

  if (msg.event === 'send stats') {
    const access = await refreshClientAccess(hub, client);
    if (!access) {
      return;
    }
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

  if (msg.event !== 'send command' && msg.event !== 'set state') return;

  const freshServer = await loadFreshServer(client.serverId);
  if (!freshServer) {
    sendJson(client.ws, 'proxy error', ['ERR_SERVER_NOT_FOUND']);
    return;
  }
  const liveSuspended = Boolean(freshServer.status === 'suspended' || freshServer.suspended === true);
  client.isSuspended = liveSuspended;
  if (liveSuspended && !client.isAdmin) {
    sendJson(client.ws, 'proxy error', ['ERR_SERVER_SUSPENDED_ACTION']);
    return;
  }

  if (msg.event === 'send command') {
    if (!allowWsEvent(client, 'cmd', WS_MAX_COMMANDS_PER_WINDOW)) {
      sendJson(client.ws, 'proxy error', ['ERR_RATE_LIMIT']);
      return;
    }
    if (client.isAdmin && !isAdminRole(client.role)) {
      sendJson(client.ws, 'proxy error', ['ERR_FORBIDDEN']);
      return;
    }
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
        audience: client.isAdmin ? 'admin' : 'both',
        ...(client.isAdmin && client.ownerId ? { targetUserId: client.ownerId } : {}),
        command: formatCommandAudit(clean),
        commandLength: clean.length,
        ip: reqMeta.ip,
        userAgent: reqMeta.userAgent,
      });
      void invalidateActivityCaches(client.ownerId);
    }
    return;
  }

  if (!allowWsEvent(client, 'power', WS_MAX_POWER_PER_WINDOW)) {
    sendJson(client.ws, 'proxy error', ['ERR_RATE_LIMIT']);
    return;
  }
  if (client.isAdmin && !isAdminRole(client.role) && client.ownerRole && client.ownerRole !== 'user') {
    sendJson(client.ws, 'proxy error', ['ERR_STAFF_FORBIDDEN_TARGET']);
    return;
  }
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

  const isStart = signal === 'start' || signal === 'restart';
  const isStop = signal === 'stop' || signal === 'kill';
  let chargeResult = null;
  if (client.isAdmin && isStart) {
    await setCache(`server:renewal:admin_override:${client.serverId}`, true, 120).catch((err) => {
      process.stderr.write(`[WsProxy] Admin override cache failed for ${client.serverId}: ${err?.message || err}\n`);
    });
  }
  if (!client.isAdmin && isStart) {
    try {
      await assertCanStartServer(freshServer, signal);
      chargeResult = await chargeServerStartMinimum(freshServer);
    } catch (err) {
      sendJson(client.ws, 'proxy error', [err?.code || 'ERR_INSUFFICIENT_COINS_TO_START']);
      return;
    }
  }

  const sent = sendUpstream(hub, 'set state', [signal]);
  if (!sent) {
    if (chargeResult) {
      await refundStartMinimum(freshServer, chargeResult, `ws_${signal}_failed`);
    }
    sendJson(client.ws, 'proxy error', ['ERR_PANEL_UNREACHABLE']);
    return;
  }

  if (isStop) {
    void flushPendingUsage(freshServer, { clearMeter: true, forceFlush: true, reason: signal }).catch((err) => {
      process.stderr.write(`[WsProxy] Stop flush failed for ${client.serverId}: ${err?.message || err}\n`);
    });
  }

  void setTransientPowerState(client.serverId, signal);
  void writeAudit(client.userId, client.isAdmin ? 'admin.server.power' : 'server.power', 'server', client.serverId, {
    actorRole: client.role,
    actorUsername: client.username,
    serverId: client.serverId,
    serverName: client.serverName,
    source: 'dashboard',
    audience: client.isAdmin ? 'admin' : 'both',
    ...(client.isAdmin && client.ownerId ? { targetUserId: client.ownerId } : {}),
    signal,
    ip: reqMeta.ip,
    userAgent: reqMeta.userAgent,
  });
  void invalidateActivityCaches(client.ownerId);
}

module.exports = { handleClientMessage };
