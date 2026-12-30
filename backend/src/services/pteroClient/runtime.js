const AppError = require('../../utils/AppError');
const {
  assertClientApiConfigured,
  assertValidIdentifier,
  assertValidSignal,
  assertValidCommand,
  clientApi,
  executeClientRequest,
  executeClientBackgroundRequest,
} = require('./core');

function normalizeServerDetails(attrs) {
  if (!attrs) return null;
  const sftp = attrs.sftp_details || {};
  const limits = attrs.limits || {};
  const featureLimits = attrs.feature_limits || {};
  const allocations = Array.isArray(attrs.relationships?.allocations?.data)
    ? attrs.relationships.allocations.data
    : [];
  const defaultAlloc =
    allocations.find((entry) => entry?.attributes?.is_default)?.attributes ||
    allocations[0]?.attributes ||
    null;
  const rawAlias = String(defaultAlloc?.ip_alias || '').trim();
  const rawIp = String(defaultAlloc?.ip || '').trim();
  const primaryHost = rawAlias && rawAlias !== '0.0.0.0' && rawAlias !== '::' ? rawAlias : rawIp;
  const primaryAllocation =
    defaultAlloc && primaryHost && defaultAlloc.port
      ? {
          ip: rawIp,
          ipAlias: rawAlias || null,
          host: primaryHost,
          port: Number(defaultAlloc.port),
        }
      : null;
  return {
    identifier: attrs.identifier,
    uuid: attrs.uuid,
    name: attrs.name,
    description: attrs.description || '',
    node: attrs.node || '',
    isNodeUnderMaintenance: Boolean(attrs.is_node_under_maintenance),
    status: attrs.status || null,
    isSuspended: Boolean(attrs.is_suspended),
    isInstalling: Boolean(attrs.is_installing),
    isTransferring: Boolean(attrs.is_transferring),
    invocation: attrs.invocation || '',
    dockerImage: attrs.docker_image || '',
    eggFeatures: Array.isArray(attrs.egg_features) ? attrs.egg_features : [],
    primaryAllocation,
    sftpDetails: {
      ip: sftp.ip || '',
      port: Number(sftp.port || 2022),
    },
    limits: {
      memoryMb: Number(limits.memory || 0),
      swapMb: Number(limits.swap || 0),
      diskMb: Number(limits.disk || 0),
      io: Number(limits.io || 0),
      cpuPercent: Number(limits.cpu || 0),
      threads: limits.threads || null,
      oomDisabled: Boolean(limits.oom_disabled),
    },
    featureLimits: {
      databases: Number(featureLimits.databases || 0),
      allocations: Number(featureLimits.allocations || 0),
      backups: Number(featureLimits.backups || 0),
    },
  };
}

async function getServerDetails(identifier) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const { data } = await executeClientRequest(() => clientApi.get(`/servers/${safeId}`));
  return normalizeServerDetails(data?.attributes);
}

async function getServerResources(identifier, { background = false } = {}) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const runner = background ? executeClientBackgroundRequest : executeClientRequest;
  const { data } = await runner(() => clientApi.get(`/servers/${safeId}/resources`));
  const attrs = data?.attributes;
  if (!attrs) {
    throw AppError.serviceUnavailable('Invalid response from panel client API', 'ERR_CLIENT_API_FAILED');
  }
  const res = attrs.resources || {};
  return {
    currentState: typeof attrs.current_state === 'string' ? attrs.current_state : 'offline',
    isSuspended: Boolean(attrs.is_suspended),
    resources: {
      memoryBytes: Number(res.memory_bytes || 0),
      cpuAbsolute: Number(res.cpu_absolute || 0),
      diskBytes: Number(res.disk_bytes || 0),
      networkRxBytes: Number(res.network_rx_bytes || 0),
      networkTxBytes: Number(res.network_tx_bytes || 0),
      uptimeMs: Number(res.uptime || 0),
    },
  };
}

async function sendPowerAction(identifier, signal) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeSignal = assertValidSignal(signal);
  await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/power`, { signal: safeSignal }),
    { retries: 0 }
  );
  return true;
}

async function sendServerCommand(identifier, command) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeCommand = assertValidCommand(command);
  await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/command`, { command: safeCommand }),
    { retries: 0 }
  );
  return true;
}

async function getWebsocketCredentials(identifier) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const { data } = await executeClientRequest(
    () => clientApi.get(`/servers/${safeId}/websocket`),
    { retries: 0 }
  );
  const creds = data?.data;
  if (!creds?.token || !creds?.socket) {
    throw AppError.serviceUnavailable('Invalid websocket response from panel client API', 'ERR_CLIENT_API_FAILED');
  }
  return {
    token: creds.token,
    socket: creds.socket,
  };
}

async function renameServer(identifier, { name, description }) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const payload = { name: String(name).trim() };
  if (description !== undefined) {
    payload.description = String(description);
  }
  await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/settings/rename`, payload),
    { retries: 0 }
  );
  return true;
}

async function reinstallServer(identifier) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/settings/reinstall`),
    { retries: 0 }
  );
  return true;
}

async function updateDockerImage(identifier, dockerImage) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  await executeClientRequest(
    () => clientApi.put(`/servers/${safeId}/settings/docker-image`, { docker_image: String(dockerImage).trim() }),
    { retries: 0 }
  );
  return true;
}

async function getActivityLogs(identifier, { page = 1, perPage = 25 } = {}) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const { data } = await executeClientRequest(() =>
    clientApi.get(`/servers/${safeId}/activity`, {
      params: { include: 'actor', page, per_page: perPage },
    })
  );
  const pagination = data?.meta?.pagination || {};
  const items = (data?.data || []).map((item) => {
    const attrs = item?.attributes || {};
    const actor = attrs.relationships?.actor?.attributes || null;
    return {
      id: attrs.id || '',
      event: attrs.event || '',
      ip: attrs.ip || null,
      isApi: Boolean(attrs.is_api),
      properties: attrs.properties || {},
      timestamp: attrs.timestamp || null,
      actor: actor
        ? {
            username: actor.username || '',
            email: actor.email || '',
          }
        : null,
    };
  });
  return {
    data: items,
    meta: {
      total: Number(pagination.total || items.length),
      page: Number(pagination.current_page || page),
      perPage: Number(pagination.per_page || perPage),
      totalPages: Number(pagination.total_pages || 1),
    },
  };
}

module.exports = {
  getServerDetails,
  getServerResources,
  sendPowerAction,
  sendServerCommand,
  getWebsocketCredentials,
  renameServer,
  reinstallServer,
  updateDockerImage,
  getActivityLogs,
};
