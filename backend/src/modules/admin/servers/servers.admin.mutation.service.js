const mongoose = require('mongoose');
const Server = require('../../../models/Server');
const Location = require('../../../models/Location');
const Egg = require('../../../models/Egg');
const { acquireLock, releaseLock } = require('../../../lib/redis');
const { invalidateServerCaches } = require('../../../utils/serverCacheInvalidation');
const { writeAudit } = require('../../../middleware/audit');
const AppError = require('../../../utils/AppError');
const { buildIdFilter, formatPublicEntity, isValidPublicId } = require('../../../utils/publicId');
const { toSafeString } = require('../../../utils/safeFields');
const { safeSendEmail, buildActionUrl } = require('../../../lib/emailNotifications');
const {
  SERVER_LIMIT_KEYS,
  withCanonicalServerLock,
  refundQueuedHourlyCharge,
  performAdminServerUpdate,
  performAdminServerDelete,
} = require('./servers.admin.shared');
const { writeBillingEventAudit } = require('../../billing/billing.audit');
const { roundCoins } = require('../../billing/billing.pricing');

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

    const serversToDelete = await Server.find(q).populate('owner', 'publicId email username').lean();
    if (serversToDelete.length === 0) {
      return { success: true, count: 0, deletedCount: 0, message: 'Queue cleared successfully (0 servers found).' };
    }

    const deletedServers = [];
    let refundedTotal = 0;
    for (const srv of serversToDelete) {
      const session = await mongoose.startSession();
      let deletedDoc = null;
      let refundedAmount = 0;
      try {
        await session.withTransaction(async () => {
          deletedDoc = await Server.findOneAndDelete(
            { _id: srv._id, status: { $in: ['queued', 'error'] } },
            { session }
          ).lean();
          if (deletedDoc && !deletedDoc.panelServerId) {
            refundedAmount = await refundQueuedHourlyCharge(
              { ...deletedDoc, owner: srv.owner },
              { session, skipAudit: true }
            );
          }
        });
      } finally {
        await session.endSession();
      }
      if (deletedDoc) {
        deletedServers.push(srv);
        refundedTotal += refundedAmount;
        if (refundedAmount > 0) {
          await writeBillingEventAudit({
            userPublicId: srv.owner?.publicId || null,
            serverPublicId: srv.publicId,
            serverName: srv.name,
            action: 'server.billing.refund',
            charged: -refundedAmount,
            hourlyRate: roundCoins(srv.billing?.hourlyRate || 0),
            balanceAfter: 0,
            reason: 'queue_clear',
          }).catch((auditErr) => {
            process.stderr.write(`[servers.admin.mutation] refund audit failed: ${auditErr?.message || auditErr}\n`);
          });
        }
      }
    }

    const uniqueOwners = [...new Set(deletedServers.map((s) => s.owner?.publicId).filter(Boolean))];
    for (const ownerId of uniqueOwners) {
      await invalidateServerCaches({ userId: ownerId });
      await writeAudit('system', 'server.delete', 'server', 'queue', {
        targetUserId: ownerId,
        clearedFromQueue: true,
        category: 'user_activity',
        audience: 'both',
      });
    }
    if (uniqueOwners.length === 0) {
      await invalidateServerCaches({ eggId, locationId });
    }
    for (const srv of deletedServers) {
      if (srv.owner?.email) {
        await safeSendEmail('serverDeletedByAdmin', srv.owner.email, {
          username: srv.owner.username || 'User',
          serverName: srv.name,
          reason: 'Removed from provisioning queue by administrator',
          actionUrl: buildActionUrl('/tickets'),
        });
      }
    }

    await writeAudit(req, 'admin.server.queue.clear', 'server', 'queue', {
      deletedCount: deletedServers.length,
      refundedTotal,
      locationId: locationId || 'all',
      eggId: eggId || 'all',
    });

    return {
      deletedCount: deletedServers.length,
      success: true,
      count: deletedServers.length,
      message: `Successfully cleared ${deletedServers.length} servers from the queue.`,
    };
  } finally {
    await releaseLock('servers:queue:clear', lockToken);
  }
};

const updateServer = async (id, data, req = null) => {
  return withCanonicalServerLock(id, 5000, async (canonical) => {
    const server = await Server.findById(canonical._id)
      .populate('owner', 'publicId pterodactylUserId email username')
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
        audience: 'both',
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
    if (server.owner?.email && SERVER_LIMIT_KEYS.some((k) => k in changes)) {
      await safeSendEmail('serverResourcesUpdated', server.owner.email, {
        username: server.owner.username || 'User',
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

    return { server: formatPublicEntity(server, 'server'), changes };
  });
};

const deleteServer = async (id, isForce = true, req = null) => {
  return withCanonicalServerLock(id, 10000, async (canonical) => {
    const server = await Server.findById(canonical._id)
      .populate('owner', 'publicId email username')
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
        audience: 'both',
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
    if (server.owner?.email) {
      await safeSendEmail('serverDeletedByAdmin', server.owner.email, {
        username: server.owner.username || 'User',
        serverName: server.name,
        reason: isForce ? 'Force-deleted by administrator' : 'Deleted by administrator',
        actionUrl: buildActionUrl('/tickets'),
      });
    }

    return formatPublicEntity(server, 'server');
  });
};

module.exports = {
  clearQueue,
  updateServer,
  deleteServer,
};
