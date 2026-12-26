const Server = require('../../../models/Server');
const Location = require('../../../models/Location');
const Egg = require('../../../models/Egg');
const { acquireLock, releaseLock } = require('../../../lib/redis');
const { invalidateServerCaches } = require('../../../utils/serverCacheInvalidation');
const { writeAudit } = require('../../../middleware/audit');
const AppError = require('../../../utils/AppError');
const { buildIdFilter, formatPublicEntity, isValidPublicId } = require('../../../utils/publicId');
const { toSafeString } = require('../../../utils/safeFields');
const {
  withCanonicalServerLock,
  refundQueuedHourlyCharge,
  performAdminServerUpdate,
  performAdminServerDelete,
} = require('./servers.admin.shared');

const clearQueue = async (query = {}, req = null) => {
  const lockToken = await acquireLock('servers:queue:clear', 10000);
  if (!lockToken) {
    throw AppError.conflict('Queue clear operation in progress', 'ERR_QUEUE_LOCKED');
  }

  try {
    const locationId = toSafeString(query.locationId).trim();
    const eggId = toSafeString(query.eggId).trim();
    const q = { status: { $in: ['queued', 'error'] } };

    if (locationId && locationId !== 'all') {
      if (!isValidPublicId(locationId, 'location')) {
        return { success: true, count: 0, deletedCount: 0, message: 'Queue cleared successfully (0 servers found).' };
      }
      const locDoc = await Location.findOne(buildIdFilter(locationId)).select('_id').lean();
      if (!locDoc) {
        return { success: true, count: 0, deletedCount: 0, message: 'Queue cleared successfully (0 servers found).' };
      }
      q.locationId = locDoc._id;
    }
    if (eggId && eggId !== 'all') {
      if (!isValidPublicId(eggId, 'egg')) {
        return { success: true, count: 0, deletedCount: 0, message: 'Queue cleared successfully (0 servers found).' };
      }
      const eggDoc = await Egg.findOne(buildIdFilter(eggId)).select('_id').lean();
      if (!eggDoc) {
        return { success: true, count: 0, deletedCount: 0, message: 'Queue cleared successfully (0 servers found).' };
      }
      q.eggId = eggDoc._id;
    }

    const serversToDelete = await Server.find(q).populate('owner', 'publicId').lean();
    if (serversToDelete.length === 0) {
      return { success: true, count: 0, deletedCount: 0, message: 'Queue cleared successfully (0 servers found).' };
    }

    let refundedTotal = 0;
    for (const srv of serversToDelete) {
      refundedTotal += await refundQueuedHourlyCharge(srv);
    }

    const result = await Server.deleteMany(q);

    const uniqueOwners = [...new Set(serversToDelete.map((s) => s.owner?.publicId).filter(Boolean))];
    for (const ownerId of uniqueOwners) {
      await invalidateServerCaches({ userId: ownerId });
      await writeAudit('system', 'server.delete', 'server', 'queue', {
        targetUserId: ownerId,
        clearedFromQueue: true,
        category: 'user_activity',
      });
    }
    if (uniqueOwners.length === 0) {
      await invalidateServerCaches({ eggId, locationId });
    }

    await writeAudit(req, 'admin.server.queue.clear', 'server', 'queue', {
      deletedCount: result.deletedCount,
      refundedTotal,
      locationId: locationId || 'all',
      eggId: eggId || 'all',
    });

    return {
      deletedCount: result.deletedCount,
      success: true,
      count: result.deletedCount,
      message: `Successfully cleared ${result.deletedCount} servers from the queue.`,
    };
  } finally {
    await releaseLock('servers:queue:clear', lockToken);
  }
};

const updateServer = async (id, data, req = null) => {
  return withCanonicalServerLock(id, 5000, async (canonical) => {
    const server = await Server.findById(canonical._id)
      .populate('owner', 'publicId pterodactylUserId')
      .populate('eggId', 'publicId hourlyRate')
      .populate('locationId', 'publicId hourlyRate platform');
    if (!server) {
      throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
    }

    const { changes } = await performAdminServerUpdate({
      server,
      ownerDoc: server.owner,
      limitsInput: data?.limits || null,
      nameInput: data?.name,
      enforceClassicQuota: false,
    });

    const publicServerId = server.publicId;
    const ownerId = server.owner?.publicId || null;
    if (ownerId) {
      await writeAudit(req?.user?.publicId || 'system', 'server.update', 'server', publicServerId, {
        serverId: publicServerId,
        serverName: server.name,
        targetUserId: ownerId,
        changes: Object.keys(changes).length > 0 ? changes : undefined,
        category: 'user_activity',
        actorRole: req?.user?.role || 'admin',
        actorUsername: req?.user?.username || 'Staff Operator',
        performedByStaff: Boolean(req?.user),
      });
    }

    await writeAudit(req, 'admin.server.update', 'server', publicServerId, {
      serverId: publicServerId,
      serverName: server.name,
      ownerId,
      changes: Object.keys(changes).length > 0 ? changes : undefined,
    });

    await invalidateServerCaches({
      userId: ownerId,
      publicServerId,
      eggId: server.eggId?.publicId || null,
      locationId: server.locationId?.publicId || null,
    });

    return { server: formatPublicEntity(server, 'server'), changes };
  });
};

const deleteServer = async (id, isForce = true, req = null) => {
  return withCanonicalServerLock(id, 10000, async (canonical) => {
    const server = await Server.findById(canonical._id)
      .populate('owner', 'publicId')
      .populate('eggId', 'publicId')
      .populate('locationId', 'publicId');
    if (!server) {
      throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
    }

    await performAdminServerDelete({ server, isForce, req });

    const publicServerId = server.publicId;
    const ownerId = server.owner?.publicId || null;
    if (ownerId) {
      await writeAudit(req?.user?.publicId || 'system', 'server.delete', 'server', publicServerId, {
        serverId: publicServerId,
        serverName: server.name,
        panelServerId: server.panelServerId,
        targetUserId: ownerId,
        category: 'user_activity',
        actorRole: req?.user?.role || 'admin',
        actorUsername: req?.user?.username || 'Staff Operator',
        performedByStaff: Boolean(req?.user),
      });
    }

    await writeAudit(req, 'admin.server.delete', 'server', publicServerId, {
      serverId: publicServerId,
      serverName: server.name,
      ownerId,
      panelServerId: server.panelServerId,
      forced: isForce,
    });

    await invalidateServerCaches({
      userId: ownerId,
      publicServerId,
      eggId: server.eggId?.publicId || null,
      locationId: server.locationId?.publicId || null,
    });

    return formatPublicEntity(server, 'server');
  });
};

module.exports = {
  clearQueue,
  updateServer,
  deleteServer,
};
