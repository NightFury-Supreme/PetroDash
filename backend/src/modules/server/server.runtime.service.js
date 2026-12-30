const { getCache, setCache, deleteCache, publishEvent } = require('../../lib/redis');
const { withLock } = require('../../utils/lock');
const clientApi = require('../../services/pterodactylClient');
const {
  mapClientApiError,
  runtimeCacheKey,
  ensureRuntimeReady,
  findAccessibleServer,
  findServerById,
} = require('./server.runtime.helpers');
const { assertPermission, powerSignalPermission } = require('./server.permissions');
const { setCachedPowerState, setTransientPowerState } = require('./server.powerState');
const {
  assertCanStartServer,
  chargeServerStartMinimum,
  refundStartMinimum,
  flushPendingUsage,
  killServerForExpiredRenewal,
} = require('../billing/billing.lifecycle');
const { isBillablePowerState } = require('../billing/billing.pricing');
const { isServerRenewalExpired } = require('../billing/billing.renewal');

const RUNTIME_CACHE_TTL_SECONDS = 5;

async function fetchResourcesForServer(server, { allowSuspended = false } = {}) {
  const identifier = await ensureRuntimeReady(server, { allowSuspended });
  const cacheKey = runtimeCacheKey(server.publicId);
  const cached = await getCache(cacheKey);
  if (cached) {
    return cached;
  }
  try {
    const stats = await clientApi.getServerResources(identifier);
    const payload = {
      serverId: server.publicId,
      identifier,
      clientApiEnabled: true,
      ...stats,
      fetchedAt: new Date().toISOString(),
    };
    await setCache(cacheKey, payload, RUNTIME_CACHE_TTL_SECONDS);
    await setCachedPowerState(server.publicId, payload.currentState, 30);
    if (isBillablePowerState(payload.currentState) && await isServerRenewalExpired(server)) {
      const overrideActive = await getCache(`server:renewal:admin_override:${server.publicId}`);
      if (!overrideActive) {
        await killServerForExpiredRenewal(server, server.owner, {
          source: 'resource_poll',
          skipStateCheck: true,
          observedState: payload.currentState,
        });
      }
    }
    return payload;
  } catch (err) {
    throw mapClientApiError(err, 'ERR_CLIENT_API_FAILED');
  }
}

async function runPowerForServer(server, signal) {
  const identifier = await ensureRuntimeReady(server, { allowSuspended: false });
  try {
    await clientApi.sendPowerAction(identifier, signal);
    await deleteCache(runtimeCacheKey(server.publicId));
    await setTransientPowerState(server.publicId, signal);
    const ownerPubId = server.owner?.publicId;
    if (ownerPubId) {
      await publishEvent(`user:${ownerPubId}:servers`, {
        type: 'SERVER_POWER_ACTION',
        serverId: server.publicId,
        signal,
      });
    }
    return {
      ok: true,
      serverId: server.publicId,
      signal,
    };
  } catch (err) {
    throw mapClientApiError(err, 'ERR_SERVER_POWER_FAILED');
  }
}

async function runCommandForServer(server, command) {
  const identifier = await ensureRuntimeReady(server, { allowSuspended: false });
  try {
    await clientApi.sendServerCommand(identifier, command);
    return {
      ok: true,
      serverId: server.publicId,
    };
  } catch (err) {
    throw mapClientApiError(err, 'ERR_SERVER_COMMAND_FAILED');
  }
}

async function fetchWebsocketForServer(server) {
  const identifier = await ensureRuntimeReady(server, { allowSuspended: false });
  try {
    const creds = await clientApi.getWebsocketCredentials(identifier);
    return {
      serverId: server.publicId,
      ...creds,
    };
  } catch (err) {
    throw mapClientApiError(err, 'ERR_CLIENT_API_FAILED');
  }
}

async function executeManagedPower(server, signal, { chargeOwnerOnStart = true } = {}) {
  const normSignal = String(signal || '').toLowerCase();
  const isStart = normSignal === 'start' || normSignal === 'restart';
  const isStop = normSignal === 'stop' || normSignal === 'kill';

  return withLock(`server:${server.publicId}`, 15000, async () => {
    let chargeResult = null;
    if (isStart && chargeOwnerOnStart) {
      await assertCanStartServer(server, normSignal);
      chargeResult = await chargeServerStartMinimum(server);
    }

    let result;
    try {
      result = await runPowerForServer(server, signal);
    } catch (panelErr) {
      if (chargeResult) {
        await refundStartMinimum(server, chargeResult, `${normSignal}_failed`);
      }
      throw panelErr;
    }

    if (isStop) {
      await flushPendingUsage(server, { clearMeter: true, forceFlush: true, reason: normSignal }).catch((err) => {
        process.stderr.write(`[ServerRuntime] Stop flush failed for ${server.publicId}: ${err?.message || err}\n`);
      });
    }
    return result;
  }, 'Server power action already in progress', 'ERR_OPERATION_IN_PROGRESS');
}

class ServerRuntimeService {
  getCapabilities() {
    return { clientApiEnabled: clientApi.isClientApiConfigured() };
  }

  async getServerResources(userId, serverId) {
    const { server } = await findAccessibleServer(userId, serverId);
    return fetchResourcesForServer(server, { allowSuspended: false });
  }

  async sendPowerAction(userId, serverId, signal) {
    const { server, access } = await findAccessibleServer(userId, serverId);
    assertPermission(access, powerSignalPermission(signal));
    const result = await executeManagedPower(server, signal, { chargeOwnerOnStart: true });
    return { server, result };
  }

  async sendCommand(userId, serverId, command) {
    const { server, access } = await findAccessibleServer(userId, serverId);
    assertPermission(access, 'control.console');
    const result = await runCommandForServer(server, command);
    return { server, result };
  }

  async getAdminServerResources(serverId) {
    const server = await findServerById(serverId);
    return fetchResourcesForServer(server, { allowSuspended: true });
  }

  async sendAdminPowerAction(serverId, signal) {
    const server = await findServerById(serverId);
    const normSignal = String(signal || '').toLowerCase();
    if (normSignal === 'start' || normSignal === 'restart') {
      await setCache(`server:renewal:admin_override:${server.publicId}`, true, 120).catch((err) => {
        process.stderr.write(`[ServerRuntime] Admin override cache failed for ${server.publicId}: ${err?.message || err}\n`);
      });
    }
    const result = await executeManagedPower(server, signal, { chargeOwnerOnStart: false });
    return { server, result };
  }

  async sendAdminCommand(serverId, command) {
    const server = await findServerById(serverId);
    const result = await runCommandForServer(server, command);
    return { server, result };
  }

  async getAdminWebsocketCredentials(serverId) {
    const server = await findServerById(serverId);
    return fetchWebsocketForServer(server);
  }
}

module.exports = new ServerRuntimeService();
