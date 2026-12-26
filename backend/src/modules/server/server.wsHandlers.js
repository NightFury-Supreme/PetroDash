const { deleteCachePattern } = require('../../lib/redis');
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

async function invalidateActivityCaches(ownerId) {
  const ops = [deleteCachePattern('admin:logs:*')];
  if (ownerId) {
    ops.push(
      deleteCachePattern(`user:activity:${ownerId}:*`),
      deleteCachePattern(`admin:users:activity:${ownerId}:*`)
    );
  }
  await Promise.allSettled(ops);
}

async function refreshClientAccess(hub, client) {
  if (!client.access || client.access.role === 'owner' || client.access.role === 'admin') {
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
      void invalidateActivityCaches(client.ownerId);
    }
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
    ...(client.isAdmin && client.ownerId ? { targetUserId: client.ownerId } : {}),
    signal,
    ip: reqMeta.ip,
    userAgent: reqMeta.userAgent,
  });
  void invalidateActivityCaches(client.ownerId);
}

module.exports = { handleClientMessage };
