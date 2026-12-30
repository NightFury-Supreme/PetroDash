'use strict';

const Server = require('../models/Server');
const { unsuspendServer, updateServerDetails } = require('../services/pterodactyl');
const { invalidateServerCaches } = require('../utils/serverCacheInvalidation');
const { invalidateUserCaches } = require('../utils/userCacheInvalidation');
const { publishEvent, acquireLock, releaseLock } = require('../lib/redis');
const { writeAudit } = require('../middleware/audit');

const LOCK_KEY = 'job:auto_unsuspend';
const LOCK_TTL_MS = 120000;

async function runAutoUnsuspendSweep() {
  const lockToken = await acquireLock(LOCK_KEY, LOCK_TTL_MS);
  if (!lockToken) return;

  try {
    const now = new Date();
    const expiredServers = await Server.find({
      status: 'suspended',
      suspendedUntil: { $ne: null, $lte: now },
      suspensionReason: { $nin: ['account_banned', 'renewal_expired'] },
    }).populate('owner', 'publicId pterodactylUserId ban');

    if (!expiredServers || expiredServers.length === 0) return;

    for (const server of expiredServers) {
      try {
        const ownerBan = server.owner?.ban;
        if (ownerBan?.isBanned && (!ownerBan.until || new Date(ownerBan.until) > now)) {
          continue;
        }

        const updated = await Server.findOneAndUpdate(
          {
            _id: server._id,
            status: 'suspended',
            suspendedUntil: { $ne: null, $lte: now },
            suspensionReason: { $nin: ['account_banned', 'renewal_expired'] },
          },
          { $set: { status: 'active', suspended: false, suspendedAt: null, suspendedUntil: null, suspensionReason: null } },
          { returnDocument: 'after' }
        );
        if (!updated) continue;

        if (server.panelServerId && server.owner?.pterodactylUserId) {
          try {
            await unsuspendServer(server.panelServerId);
            await updateServerDetails(server.panelServerId, {
              name: server.name,
              user: server.owner.pterodactylUserId,
              description: '',
            });
          } catch (panelErr) {
            await Server.updateOne(
              { _id: server._id },
              {
                $set: {
                  status: 'suspended',
                  suspended: true,
                  suspendedAt: server.suspendedAt || new Date(),
                  suspendedUntil: server.suspendedUntil,
                  suspensionReason: server.suspensionReason,
                },
              }
            );
            throw panelErr;
          }
        }

        const publicServerId = server.publicId;
        const ownerPublicId = server.owner?.publicId;
        if (ownerPublicId) {
          await invalidateServerCaches({ userId: ownerPublicId, publicServerId });
          await invalidateUserCaches(ownerPublicId);
          await publishEvent(`user:${ownerPublicId}:servers`, { type: 'SERVER_ACTIVE', serverId: publicServerId });
        }

        await writeAudit('system', 'server.unsuspend', 'server', publicServerId, {
          serverName: server.name,
          panelServerId: server.panelServerId,
          targetUserId: ownerPublicId,
          userId: ownerPublicId,
          status: 'active',
          source: 'auto_unsuspend_job',
          audience: 'both',
          changes: { status: 'Unsuspended automatically after suspension period expired' },
        });
      } catch (err) {
        process.stderr.write(`[AutoUnsuspend] failed for ${server.publicId}: ${err.message}\n`);
      }
    }
  } catch (error) {
    process.stderr.write(`[AutoUnsuspend] sweep failed: ${error.message}\n`);
  } finally {
    await releaseLock(LOCK_KEY, lockToken);
  }
}

let autoUnsuspendStartupTimer = null;
let autoUnsuspendInterval = null;
const INTERVAL_MS = 60 * 1000;

function startAutoUnsuspendJob() {
  if (autoUnsuspendInterval || autoUnsuspendStartupTimer) return;
  autoUnsuspendStartupTimer = setTimeout(() => {
    autoUnsuspendStartupTimer = null;
    runAutoUnsuspendSweep();
  }, 10000);
  if (autoUnsuspendStartupTimer.unref) autoUnsuspendStartupTimer.unref();
  autoUnsuspendInterval = setInterval(runAutoUnsuspendSweep, INTERVAL_MS);
  if (autoUnsuspendInterval.unref) autoUnsuspendInterval.unref();
  process.stdout.write('[Job] Started auto-unsuspend servers job (runs every 60 seconds)\n');
}

function stopAutoUnsuspendJob() {
  if (autoUnsuspendStartupTimer) {
    clearTimeout(autoUnsuspendStartupTimer);
    autoUnsuspendStartupTimer = null;
  }
  if (autoUnsuspendInterval) {
    clearInterval(autoUnsuspendInterval);
    autoUnsuspendInterval = null;
  }
}

module.exports = {
  runAutoUnsuspendSweep,
  startAutoUnsuspendJob,
  stopAutoUnsuspendJob,
};
