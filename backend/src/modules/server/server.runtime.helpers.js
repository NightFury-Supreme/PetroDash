const Server = require('../../models/Server');
const User = require('../../models/User');
const { getServer: getPanelServer } = require('../../services/pterodactyl');
const clientApi = require('../../services/pterodactylClient');
const { buildIdFilter } = require('../../utils/publicId');
const AppError = require('../../utils/AppError');
const {
  OWNER_PERMISSIONS,
  STAFF_SUPPORT_PERMISSIONS,
  assertPermission,
  resolveUserServerAccess,
} = require('./server.permissions');
const { isAdminRole, assertStaffCanManageTarget } = require('../../lib/roles');

const NON_RUNTIME_STATUSES = new Set(['queued', 'creating', 'reinstalling', 'deleting', 'error']);

function mapClientApiError(err, fallbackCode = 'ERR_CLIENT_API_FAILED') {
  if (err instanceof AppError) {
    return err;
  }
  const status = err?.response?.status;
  if (status === 404) {
    return AppError.notFound('Resource not found on panel', 'ERR_PANEL_SERVER_NOT_FOUND');
  }
  if (status === 409) {
    return AppError.conflict('Server action cannot run in current state', 'ERR_SERVER_POWER_CONFLICT');
  }
  if (status === 422) {
    const firstDetail = err?.response?.data?.errors?.[0]?.detail;
    return AppError.badRequest(firstDetail || 'Panel rejected the request payload', 'ERR_PANEL_VALIDATION');
  }
  if (status === 400) {
    const firstDetail = err?.response?.data?.errors?.[0]?.detail;
    return AppError.badRequest(firstDetail || 'Invalid request for server', 'ERR_BAD_REQUEST');
  }
  if (status === 401 || status === 403) {
    return AppError.serviceUnavailable('Pterodactyl client API authorization failed', 'ERR_CLIENT_API_UNAUTHORIZED');
  }
  if (status === 429) {
    return AppError.tooManyRequests('Panel rate limit exceeded', 'ERR_PANEL_RATE_LIMITED');
  }
  if (!status || status === 502 || status === 503 || status === 504) {
    return AppError.serviceUnavailable('Server node is currently unreachable', 'ERR_PANEL_UNREACHABLE');
  }
  return AppError.serviceUnavailable('Panel client API request failed', fallbackCode);
}

function runtimeCacheKey(publicServerId) {
  return `server:runtime:${publicServerId}`;
}

async function resolveIdentifier(server) {
  if (server.identifier) {
    return server.identifier;
  }
  if (!server.panelServerId) {
    throw AppError.badRequest('Server identifier is not available yet', 'ERR_SERVER_IDENTIFIER_MISSING');
  }
  try {
    const panelResponse = await getPanelServer(server.panelServerId);
    const identifier = panelResponse?.attributes?.identifier || null;
    if (!identifier) {
      throw AppError.badRequest('Server identifier is not available yet', 'ERR_SERVER_IDENTIFIER_MISSING');
    }
    await Server.updateOne({ _id: server._id }, { $set: { identifier } });
    server.identifier = identifier;
    return identifier;
  } catch (err) {
    throw mapClientApiError(err, 'ERR_PANEL_UNREACHABLE');
  }
}

async function ensureRuntimeReady(server, { allowSuspended = false } = {}) {
  if (!clientApi.isClientApiConfigured()) {
    throw AppError.serviceUnavailable(
      'Pterodactyl client API key is not configured',
      'ERR_CLIENT_API_NOT_CONFIGURED'
    );
  }
  if (server.status === 'reinstalling') {
    throw AppError.conflict('Server is reinstalling. Please try again later.', 'ERR_SERVER_REINSTALLING');
  }
  if (server.status === 'creating') {
    throw AppError.conflict('Server is still being created. Please wait a moment.', 'ERR_SERVER_CREATING');
  }
  if (server.status === 'queued') {
    throw AppError.conflict('Server is queued for creation. Please wait a moment.', 'ERR_SERVER_QUEUED');
  }
  if (server.status === 'error') {
    throw AppError.conflict('Server provisioning failed.', 'ERR_SERVER_ERROR');
  }
  if (NON_RUNTIME_STATUSES.has(server.status)) {
    throw AppError.conflict('Server is not ready for runtime operations', 'ERR_SERVER_NOT_READY');
  }
  const isSuspended = server.status === 'suspended' || server.suspended === true;
  if (!allowSuspended && isSuspended) {
    throw AppError.forbidden('Runtime actions are blocked while server is suspended', 'ERR_SERVER_SUSPENDED_ACTION');
  }
  return resolveIdentifier(server);
}

async function findOwnedServer(userId, serverId) {
  const user = await User.findOne(buildIdFilter(userId)).select('_id publicId').lean();
  if (!user) {
    throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
  }
  const server = await Server.findOne({ ...buildIdFilter(serverId), owner: user._id })
    .populate('owner', 'publicId coins')
    .populate('eggId', 'name icon publicId hourlyRate')
    .populate('locationId', 'name flag publicId hourlyRate')
    .lean();
  if (!server) {
    throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
  }
  return server;
}

async function findAccessibleServer(userId, serverId) {
  const user = await User.findOne(buildIdFilter(userId)).select('_id publicId email username').lean();
  if (!user) {
    throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
  }
  const server = await Server.findOne(buildIdFilter(serverId))
    .populate('owner', 'publicId username email coins')
    .populate('eggId', 'name icon publicId hourlyRate')
    .populate('locationId', 'name flag publicId hourlyRate')
    .lean();
  if (!server) {
    throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
  }
  if (!server.identifier && server.panelServerId) {
    await resolveIdentifier(server);
  }
  const access = await resolveUserServerAccess(user, server);
  if (!access) {
    throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
  }
  return { server, access, caller: user };
}

async function findServerById(serverId) {
  const server = await Server.findOne(buildIdFilter(serverId))
    .populate('owner', 'publicId username email coins role')
    .populate('eggId', 'name icon publicId hourlyRate')
    .populate('locationId', 'name flag publicId hourlyRate')
    .lean();
  if (!server) {
    throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
  }
  return server;
}

async function resolveManagedServer({
  userId,
  serverId,
  isAdmin = false,
  actorRole = 'admin',
  allowSuspended = false,
  requiredPermission = null,
}) {
  let server;
  let access;
  let caller = null;
  if (isAdmin) {
    server = await findServerById(serverId);
    assertStaffCanManageTarget({ user: { role: actorRole } }, server.owner);
    access = isAdminRole(actorRole)
      ? { role: 'admin', permissions: OWNER_PERMISSIONS, subuserUuid: null }
      : { role: 'staff', permissions: STAFF_SUPPORT_PERMISSIONS, subuserUuid: null };
  } else {
    const resolved = await findAccessibleServer(userId, serverId);
    server = resolved.server;
    access = resolved.access;
    caller = resolved.caller;
  }
  assertPermission(access, requiredPermission);
  const identifier = await ensureRuntimeReady(server, { allowSuspended });
  return { server, identifier, access, caller };
}

module.exports = {
  mapClientApiError,
  runtimeCacheKey,
  resolveIdentifier,
  ensureRuntimeReady,
  findOwnedServer,
  findAccessibleServer,
  findServerById,
  resolveManagedServer,
};
