const User = require('../../models/User');
const Server = require('../../models/Server');
const PendingDeletion = require('../../models/PendingDeletion');
const { calculateUserTotalResources } = require('../../utils/resourceCalculator');
const {
  getServer: getPanelServer,
  updateServerDetails,
  updateServerBuild,
  forceDeleteServer
} = require('../../services/pterodactyl');
const { acquireLock, releaseLock, publishEvent } = require('../../lib/redis');
const { invalidateServerCaches } = require('../../utils/serverCacheInvalidation');
const { writeAudit } = require('../../middleware/audit');
const { sendServerDeletedEmail } = require('./server.mail');
const AppError = require('../../utils/AppError');
const { buildIdFilter, formatPublicEntity } = require('../../utils/publicId');
const { pickAllowedFields, computeFieldDiffs } = require('../../utils/safeFields');
const { prepareHourlyResize } = require('../billing/billing.serverHooks');
const { flushPendingUsage } = require('../billing/billing.metering');
const { isServerHourlyMode } = require('../billing/billing.pricing');
const { SERVER_LIMIT_KEYS, buildResizePayload } = require('./server.mutation.helpers');

class ServerMutationService {
  async updateServer(userId, serverId, { name, limits }) {
    const lockToken = await acquireLock(`user:${userId}:server`, 15000);
    if (!lockToken) {
      throw new AppError('Another server operation is currently in progress. Please wait a moment.', 429, 'ERR_SERVER_LOCKED');
    }

    const lockTimeout = new Date(Date.now() - 30000);
    const user = await User.findOneAndUpdate(
      {
        ...buildIdFilter(userId),
        $or: [
          { serverLock: { $exists: false } },
          { serverLock: null },
          { serverLock: { $lt: lockTimeout } }
        ]
      },
      { $set: { serverLock: new Date() } },
      { returnDocument: 'after' }
    );

    if (!user) {
      await releaseLock(`user:${userId}:server`, lockToken);
      throw new AppError('Another server operation is currently in progress. Please wait a moment.', 429, 'ERR_SERVER_LOCKED');
    }

    try {
      const server = await Server.findOne({ ...buildIdFilter(serverId), owner: user._id })
        .populate('locationId', 'hourlyRate platform')
        .populate('eggId', 'hourlyRate');
      if (!server) {
        throw AppError.notFound('Server not found or access denied', 'ERR_SERVER_NOT_FOUND');
      }

      if (server.status && server.status.toLowerCase() === 'reinstalling') {
        throw AppError.conflict('Server is reinstalling. Please try again later.', 'ERR_SERVER_REINSTALLING');
      }
      if (server.status && server.status.toLowerCase() === 'creating') {
        throw AppError.forbidden('Cannot edit server while it is being created', 'ERR_SERVER_CREATING');
      }

      let panelServerResponse = null;
      let panelSuspended = false;

      if (server.panelServerId) {
        try {
          panelServerResponse = await getPanelServer(server.panelServerId);
          const panelAttributes = panelServerResponse?.attributes;
          panelSuspended = Boolean(
            panelAttributes?.suspended === true ||
            panelAttributes?.suspended === 1 ||
            panelAttributes?.status === 'suspended'
          );
        } catch (panelErr) {
          process.stderr.write(`[ServerMutation] Failed to fetch panel server ${server.panelServerId}: ${panelErr?.message || panelErr}\n`);
        }
      }

      const serverStatus = server.status?.toLowerCase();
      const locallySuspended = serverStatus === 'suspended' || server.suspended === true;
      if (locallySuspended || panelSuspended) {
        throw AppError.forbidden('Cannot update suspended server. Contact staff for assistance.', 'ERR_SERVER_SUSPENDED');
      }

      if (serverStatus === 'installing' || serverStatus === 'transferring') {
        throw AppError.conflict(`Cannot update server while it is ${serverStatus}`, 'ERR_SERVER_BUSY');
      }

      const changes = {};

      if (name && typeof name === 'string' && name.trim()) {
        const newName = name.trim();
        if (newName !== server.name) {
          if (server.panelServerId) {
            try {
              await updateServerDetails(server.panelServerId, {
                name: newName,
                user: user.pterodactylUserId,
              });
            } catch (panelError) {
              process.stderr.write(`[ServerMutation] Panel rename failed for ${server.publicId}: ${panelError?.message || panelError}\n`);
              throw AppError.badRequest('Panel rename failed', 'ERR_PANEL_RENAME_FAILED');
            }
          }
          changes.name = { old: server.name, new: newName };
          server.name = newName;
        }
      }

      if (limits && typeof limits === 'object') {
        const sanitizedLimits = Object.fromEntries(
          Object.entries(pickAllowedFields(limits, SERVER_LIMIT_KEYS)).map(([k, v]) => [k, Number(v)])
        );
        const currentLimits = pickAllowedFields(server.limits || {}, SERVER_LIMIT_KEYS);
        const newLimits = { ...currentLimits, ...sanitizedLimits };
        const serverIsHourly = isServerHourlyMode(server);
        const hourlyResize = serverIsHourly
          ? await prepareHourlyResize({ user, server, newLimits, location: server.locationId, egg: server.eggId })
          : null;

        if (serverIsHourly && !hourlyResize) {
          throw AppError.conflict('Unable to prepare hourly resize for server', 'ERR_BILLING_RESIZE_UNAVAILABLE');
        }

        if (!serverIsHourly) {
          const { totalResources: userLimits } = await calculateUserTotalResources(user);
          const otherServers = await Server.find({ owner: user._id, _id: { $ne: server._id } }).select('limits').lean();
          const used = otherServers.reduce((acc, s) => {
            const l = s.limits || {};
            for (const k of SERVER_LIMIT_KEYS) acc[k] += Number(l[k]) || 0;
            return acc;
          }, { diskMb: 0, memoryMb: 0, cpuPercent: 0, backups: 0, databases: 0, allocations: 0 });
          const remaining = Object.fromEntries(
            SERVER_LIMIT_KEYS.map((k) => [k, Math.max(0, Number(userLimits[k] || 0) - used[k])])
          );
          const min = { diskMb: 100, memoryMb: 128, cpuPercent: 10, backups: 0, databases: 0, allocations: 1 };
          const violations = {};
          for (const k of SERVER_LIMIT_KEYS) {
            if (newLimits[k] < min[k]) violations[k] = `Minimum ${k} is ${min[k]}`;
            else if (newLimits[k] > remaining[k]) violations[k] = `Exceeds remaining ${k} (${remaining[k]} available)`;
          }
          if (Object.keys(violations).length > 0) {
            throw AppError.badRequest('Requested resources exceed your limits', 'ERR_SERVER_LIMIT_EXCEEDED', { violations, remaining, limits: userLimits });
          }
        } else {
          server.billing.hourlyRate = hourlyResize.hourlyRate;
          server.billing.prepaidRunningSeconds = hourlyResize.prepaidRunningSeconds;
          changes.hourlyRate = { old: hourlyResize.oldRate, new: hourlyResize.hourlyRate };
        }

        const diffs = computeFieldDiffs(sanitizedLimits, currentLimits, newLimits, SERVER_LIMIT_KEYS);
        server.limits = newLimits;
        if (Object.keys(diffs).length > 0) changes.limits = diffs;

        if (server.panelServerId) {
          try {
            if (!panelServerResponse) {
              panelServerResponse = await getPanelServer(server.panelServerId);
            }
            const panelServer = panelServerResponse?.attributes;
            const allocations = panelServerResponse?.relationships?.allocations?.data;
            let allocationId = null;
            if (allocations && allocations.length > 0) {
              allocationId = allocations[0]?.attributes?.id || allocations[0]?.id;
            } else if (panelServer?.allocation) {
              allocationId = panelServer.allocation;
            }

            if (!allocationId) {
              throw AppError.badRequest('Could not find allocation ID for server', 'ERR_SERVER_ALLOCATION_NOT_FOUND');
            }

            await updateServerBuild(
              server.panelServerId,
              buildResizePayload(allocationId, newLimits, panelServer, server.locationId)
            );
          } catch (panelError) {
            if (panelError instanceof AppError) throw panelError;
            process.stderr.write(`[ServerMutation] Panel build update failed for ${server.publicId}: ${panelError?.message || panelError}\n`);
            throw AppError.badRequest('Panel update failed', 'ERR_PANEL_UPDATE_FAILED');
          }
        }
      }

      server.updatedAt = new Date();
      await server.save();

      const publicServerId = server.publicId;
      await invalidateServerCaches({ userId, publicServerId });
      await publishEvent(`user:${userId}:servers`, { type: 'SERVER_UPDATED', serverId: publicServerId });
      const updatedServer = await Server.findById(server._id).lean();
      const formattedServer = updatedServer ? formatPublicEntity(updatedServer, 'server') : null;

      return { server: formattedServer, changes, user };
    } finally {
      await User.updateOne(buildIdFilter(userId), { $set: { serverLock: null } });
      await releaseLock(`user:${userId}:server`, lockToken);
    }
  }

  async deleteServer(userId, serverId, reqHost = '') {
    const lockToken = await acquireLock(`user:${userId}:server`, 15000);
    if (!lockToken) {
      throw new AppError('Another server operation is in progress. Please wait a moment.', 429, 'ERR_SERVER_LOCKED');
    }

    const lockTimeout = new Date(Date.now() - 30000);
    const user = await User.findOneAndUpdate(
      {
        ...buildIdFilter(userId),
        $or: [
          { serverLock: { $exists: false } },
          { serverLock: null },
          { serverLock: { $lt: lockTimeout } }
        ]
      },
      { $set: { serverLock: new Date() } },
      { returnDocument: 'after' }
    );

    if (!user) {
      await releaseLock(`user:${userId}:server`, lockToken);
      throw new AppError('Another server operation is in progress. Please wait a moment.', 429, 'ERR_SERVER_LOCKED');
    }

    try {
      const server = await Server.findOne({ ...buildIdFilter(serverId), owner: user._id })
        .populate('eggId', 'publicId')
        .populate('locationId', 'publicId');
      if (!server) throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');

      if (server.status && server.status.toLowerCase() === 'reinstalling') {
        throw AppError.conflict('Server is reinstalling. Please try again later.', 'ERR_SERVER_REINSTALLING');
      }
      if (server.status && server.status.toLowerCase() === 'creating') {
        throw AppError.forbidden('Cannot delete creating server', 'ERR_SERVER_CREATING');
      }

      const serverStatus = server.status?.toLowerCase();
      if (serverStatus === 'suspended' || server.suspended === true) {
        throw AppError.forbidden('Cannot delete suspended server. Contact staff for assistance.', 'ERR_SERVER_SUSPENDED');
      }

      let serverIdentifier = null;
      if (server.panelServerId) {
        try {
          try {
            const panelServerData = await getPanelServer(server.panelServerId);
            serverIdentifier = panelServerData?.attributes?.identifier;
          } catch (panelErr) {
            process.stderr.write(`[ServerMutation] Failed to fetch panel identifier for ${server.panelServerId}: ${panelErr?.message || panelErr}\n`);
          }
          await forceDeleteServer(server.panelServerId);
        } catch (panelError) {
          const status = panelError?.response?.status;
          if (status !== 404) {
            await PendingDeletion.create({ resourceType: 'server', panelId: server.panelServerId });
          }
        }
      }

      const eggId = server.eggId?.publicId || null;
      const locationId = server.locationId?.publicId || null;
      const publicDeletedServerId = server.publicId;
      try {
        await flushPendingUsage(server, { clearMeter: true, forceFlush: true, reason: 'delete' });
      } catch (flushErr) {
        process.stderr.write(`[ServerMutation] Failed to flush billing usage on delete for ${publicDeletedServerId}: ${flushErr?.message || flushErr}\n`);
        await writeAudit(null, 'server.billing.flush_failed', 'server', publicDeletedServerId, {
          reason: 'delete',
          error: flushErr?.message || String(flushErr),
          success: false,
          severity: 'ERROR',
          category: 'system_event',
        }).catch((auditErr) => {
          process.stderr.write(`[ServerMutation] Failed to audit flush failure for ${publicDeletedServerId}: ${auditErr?.message || auditErr}\n`);
        });
      }
      await Server.deleteOne({ _id: server._id });

      sendServerDeletedEmail(user, server, serverIdentifier, reqHost).catch((mailErr) => {
        process.stderr.write(`[ServerMutation] Failed to send serverDeleted email for ${publicDeletedServerId}: ${mailErr?.message || mailErr}\n`);
      });

      await invalidateServerCaches({ userId, publicServerId: publicDeletedServerId, eggId, locationId });
      await publishEvent(`user:${userId}:servers`, { type: 'SERVER_DELETED', serverId: publicDeletedServerId });

      return { server, user };
    } finally {
      await User.updateOne(buildIdFilter(userId), { $set: { serverLock: null } });
      await releaseLock(`user:${userId}:server`, lockToken);
    }
  }
}

module.exports = new ServerMutationService();
