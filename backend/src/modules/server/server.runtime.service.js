const { getCache, setCache, deleteCache, publishEvent } = require('../../lib/redis');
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
    const result = await runPowerForServer(server, signal);
    return { server, result };
  }

  async sendCommand(userId, serverId, command) {
    const { server, access } = await findAccessibleServer(userId, serverId);
    assertPermission(access, 'control.console');
    const result = await runCommandForServer(server, command);
    return { server, result };
  }

  async getWebsocketCredentials(userId, serverId) {
    const { server, access } = await findAccessibleServer(userId, serverId);
    assertPermission(access, 'control.console');
    return fetchWebsocketForServer(server);
  }

  async getAdminServerResources(serverId) {
    const server = await findServerById(serverId);
    return fetchResourcesForServer(server, { allowSuspended: true });
  }

  async sendAdminPowerAction(serverId, signal) {
    const server = await findServerById(serverId);
    const result = await runPowerForServer(server, signal);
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
