const Server = require('../../../models/Server');
const User = require('../../../models/User');
const AppError = require('../../../utils/AppError');
const { getServer: getPanelServer } = require('../../../services/pterodactyl');
const { invalidateUserCaches } = require('../../../utils/userCacheInvalidation');
const { invalidateServerCaches } = require('../../../utils/serverCacheInvalidation');
const { writeAudit } = require('../../../middleware/audit');
const { extractAdminActor } = require('../../../utils/controllerHelpers');
const { isValidEntityId, buildIdFilter, formatPublicEntity } = require('../../../utils/publicId');
const { assertStaffCanManageTarget } = require('../../../lib/roles');
const { attachPowerStates } = require('../../server/server.powerState');
const { safeSendEmail, buildActionUrl } = require('../../../lib/emailNotifications');
const {
  SERVER_LIMIT_KEYS,
  withCanonicalServerLock,
  applyHourlyRateOnSync,
  performAdminServerUpdate,
  performAdminServerDelete,
} = require('./../servers/servers.admin.shared');

const deleteServer = async (req, id, serverId) => {
  if (!isValidEntityId(String(id), 'user') || !isValidEntityId(String(serverId), 'server')) {
    throw new AppError('Server not found', 404, 'ERR_SERVER_NOT_FOUND');
  }

  return withCanonicalServerLock(serverId, 10000, async (canonical) => {
    const user = await User.findOne(buildIdFilter(id));
    if (!user) throw new AppError('Server not found', 404, 'ERR_SERVER_NOT_FOUND');

    const server = await Server.findOne({ _id: canonical._id, owner: user._id })
      .populate('owner', 'publicId')
      .populate('eggId', 'publicId')
      .populate('locationId', 'publicId');
    if (!server) throw new AppError('Server not found', 404, 'ERR_SERVER_NOT_FOUND');

    await performAdminServerDelete({ server, isForce: true, req });

    const { adminId, adminUsername, adminRole } = extractAdminActor(req);
    const publicServerId = server.publicId;
    const publicUserId = user.publicId;

    await writeAudit(req, 'admin.user.server.delete', 'server', publicServerId, {
      targetUserId: publicUserId,
      owner: publicUserId,
      serverName: server.name,
      adminId,
      adminUsername,
      adminRole,
    });

    await invalidateUserCaches(publicUserId);
    await invalidateServerCaches({
      userId: publicUserId,
      publicServerId,
      eggId: server.eggId?.publicId || null,
      locationId: server.locationId?.publicId || null,
    });
    if (user.email) {
      await safeSendEmail('serverDeletedByAdmin', user.email, {
        username: user.username || 'User',
        serverName: server.name,
        reason: 'Deleted by administrator',
        actionUrl: buildActionUrl('/tickets'),
      });
    }
    return { ok: true };
  });
};

const getServer = async (id, serverId, req = null) => {
  if (!isValidEntityId(String(id), 'user') || !isValidEntityId(String(serverId), 'server')) {
    throw new AppError('Server not found', 404, 'ERR_SERVER_NOT_FOUND');
  }
  const user = await User.findOne(buildIdFilter(id));
  if (!user) throw new AppError('Server not found', 404, 'ERR_SERVER_NOT_FOUND');
  if (req?.user) {
    assertStaffCanManageTarget(req, user);
  }

  const base = (process.env.PTERO_BASE_URL || '').replace(/\/$/, '');
  const server = await Server.findOne({ ...buildIdFilter(serverId), owner: user._id })
    .populate('eggId', 'name icon publicId hourlyRate')
    .populate('locationId', 'name flag publicId hourlyRate platform')
    .lean();
  if (!server) throw new AppError('Server not found', 404, 'ERR_SERVER_NOT_FOUND');

  let clientUrl = base;
  const isSuspended = server.status === 'suspended' || Boolean(server.suspended);
  try {
    const panelResponse = await getPanelServer(server.panelServerId);
    const panel = panelResponse?.attributes || panelResponse;
    const identifier = panel?.identifier || panel?.uuid || null;
    if (identifier) clientUrl = `${base}/server/${identifier}`;
    const suspended = isSuspended || panel?.suspended === true || panel?.suspended === 1;
    const panelBuild = panel?.limits || panel?.build || {};
    const panelFeatures = panel?.feature_limits || {};
    const updatedLimits = {
      diskMb: Number(panelBuild.disk ?? server.limits?.diskMb ?? 0),
      memoryMb: Number(panelBuild.memory ?? server.limits?.memoryMb ?? 0),
      cpuPercent: Number(panelBuild.cpu ?? server.limits?.cpuPercent ?? 0),
      backups: Number(panelFeatures.backups ?? server.limits?.backups ?? 0),
      databases: Number(panelFeatures.databases ?? server.limits?.databases ?? 0),
      allocations: Number(panelFeatures.allocations ?? server.limits?.allocations ?? 0),
    };
    const hasChange = ['diskMb', 'memoryMb', 'cpuPercent', 'backups', 'databases', 'allocations'].some(
      (k) => Number(server.limits?.[k] || 0) !== Number(updatedLimits[k] || 0)
    );
    let nextBilling = server.billing;
    if (hasChange) {
      const updateSet = { limits: updatedLimits };
      const nextRate = await applyHourlyRateOnSync(server, updatedLimits);
      if (nextRate !== null) {
        updateSet['billing.hourlyRate'] = nextRate;
        nextBilling = { ...(server.billing || {}), hourlyRate: nextRate };
      }
      await Server.updateOne({ _id: server._id }, { $set: updateSet });
    }
    const [withPower] = await attachPowerStates([{ id: server.publicId, identifier: identifier || server.identifier, status: server.status, suspended, unreachable: false }]);
    return formatPublicEntity({ ...server, limits: updatedLimits, billing: nextBilling, clientUrl, suspended, unreachable: false, powerState: withPower?.powerState || null }, 'server');
  } catch (panelErr) {
    process.stderr.write(`[users.admin.servers] panel fetch failed for ${server.publicId}: ${panelErr?.message || panelErr}\n`);
    return formatPublicEntity({ ...server, clientUrl, suspended: isSuspended, unreachable: true }, 'server');
  }
};

const updateServer = async (req, id, serverId, data) => {
  if (!isValidEntityId(String(id), 'user') || !isValidEntityId(String(serverId), 'server')) {
    throw new AppError('Server not found', 404, 'ERR_SERVER_NOT_FOUND');
  }

  return withCanonicalServerLock(serverId, 5000, async (canonical) => {
    const user = await User.findOne(buildIdFilter(id));
    if (!user) throw new AppError('User not found', 404, 'ERR_SERVER_NOT_FOUND');

    const server = await Server.findOne({ _id: canonical._id, owner: user._id })
      .populate('eggId', 'publicId hourlyRate')
      .populate('locationId', 'publicId hourlyRate platform');
    if (!server) throw new AppError('Server not found', 404, 'ERR_SERVER_NOT_FOUND');

    const { changes } = await performAdminServerUpdate({
      server,
      ownerDoc: user,
      limitsInput: data?.limits || null,
      nameInput: data?.name,
      enforceClassicQuota: true,
    });

    const { adminId, adminUsername, adminRole } = extractAdminActor(req);
    const publicServerId = server.publicId;
    const publicUserId = user.publicId;

    await writeAudit(req, 'admin.user.server.update', 'server', publicServerId, {
      targetUserId: publicUserId,
      owner: publicUserId,
      serverName: server.name,
      changed: Object.keys(changes).length > 0 ? changes : data,
      adminId,
      adminUsername,
      adminRole,
    });

    await invalidateUserCaches(publicUserId);
    await invalidateServerCaches({
      userId: publicUserId,
      publicServerId,
      eggId: server.eggId?.publicId || null,
      locationId: server.locationId?.publicId || null,
    });

    const updatedServer = await Server.findById(server._id).lean();
    if (user.email && SERVER_LIMIT_KEYS.some((k) => k in changes)) {
      await safeSendEmail('serverResourcesUpdated', user.email, {
        username: user.username || 'User',
        serverName: server.name,
        cpu: `${server.limits?.cpuPercent || 0}%`,
        ram: `${server.limits?.memoryMb || 0} MB`,
        disk: `${server.limits?.diskMb || 0} MB`,
        backups: server.limits?.backups || 0,
        databases: server.limits?.databases || 0,
        allocations: server.limits?.allocations || 0,
        actionUrl: buildActionUrl(`/servers/${publicServerId}`),
      });
    }
    return { server: formatPublicEntity(updatedServer, 'server') };
  });
};

module.exports = {
  deleteServer,
  getServer,
  updateServer,
};
