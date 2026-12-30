'use strict';

const User = require('../models/User');
const Server = require('../models/Server');
const { suspendServer, unsuspendServer, updateServerDetails } = require('../services/pterodactyl');
const { calculateUserTotalResources } = require('../utils/resourceCalculator');
const { writeAudit } = require('../middleware/audit');
const { invalidateServerCaches } = require('../utils/serverCacheInvalidation');
const { invalidateUserCaches } = require('../utils/userCacheInvalidation');
const { publishEvent } = require('../lib/redis');
const { enqueueBackgroundEmail } = require('../lib/backgroundEmailQueue');
const { safeSendEmail, buildActionUrl, formatDateTimeUtc } = require('../lib/emailNotifications');

async function buildUserResourcePool(userId) {
  const user = await User.findOne({ publicId: userId }).lean();
  if (!user) return null;
  const { totalResources, activePlans } = await calculateUserTotalResources(user);
  return { user, pool: totalResources, activePlans };
}

async function doSuspend(server, reason, extraMeta = {}, options = {}) {
  const { deferEmail = false } = options;
  const cleanReason = (reason || '').trim();
  const description = cleanReason || 'Suspended by compliance check';
  let panelSuspended = false;

  try {
    if (server.panelServerId && server.owner?.pterodactylUserId) {
      await suspendServer(server.panelServerId);
      panelSuspended = true;
      try {
        await updateServerDetails(server.panelServerId, {
          name: server.name,
          user: server.owner.pterodactylUserId,
          description,
        });
      } catch (detailErr) {
        process.stderr.write(`[Compliance] doSuspend updateServerDetails failed for ${server.publicId}: ${detailErr.message}\n`);
      }
    }

    await Server.findByIdAndUpdate(server._id, {
      status: 'suspended',
      suspended: true,
      suspendedAt: server.suspendedAt || new Date(),
      suspendedUntil: null,
      suspensionReason: cleanReason || null,
    });

    const ownerPublicId = server.owner?.publicId;
    if (ownerPublicId) {
      await invalidateServerCaches({ userId: ownerPublicId, publicServerId: server.publicId }).catch((cacheErr) => {
        process.stderr.write(`[Compliance] doSuspend cache error for ${server.publicId}: ${cacheErr.message}\n`);
      });
      await invalidateUserCaches(ownerPublicId).catch((cacheErr) => {
        process.stderr.write(`[Compliance] doSuspend user cache error for ${ownerPublicId}: ${cacheErr.message}\n`);
      });
      await publishEvent(`user:${ownerPublicId}:servers`, { type: 'SERVER_UPDATED', serverId: server.publicId }).catch((pubErr) => {
        process.stderr.write(`[Compliance] doSuspend publish error for ${server.publicId}: ${pubErr.message}\n`);
      });
    }

    await writeAudit('system', 'server.compliance.suspended', 'server', server.publicId, {
      serverName: server.name,
      panelServerId: server.panelServerId,
      targetUserId: ownerPublicId,
      userId: ownerPublicId,
      reason: cleanReason,
      description,
      category: 'system_event',
      audience: 'both',
      ...extraMeta,
    }).catch((audErr) => process.stderr.write(`[Compliance] audit error: ${audErr.message}\n`));
    const ownerEmail = server.owner?.email
      || (ownerPublicId ? (await User.findOne({ publicId: ownerPublicId }).select('email username').lean())?.email : null);
    if (ownerEmail) {
      const ownerName = server.owner?.username || 'User';
      const sendTask = cleanReason === 'renewal_expired'
        ? () => safeSendEmail('serverSuspendedRenewal', ownerEmail, {
          username: ownerName,
          serverName: server.name,
          expiresAt: formatDateTimeUtc(server.renewal?.expiresAt),
          actionUrl: buildActionUrl(`/servers/${server.publicId}`),
        })
        : () => safeSendEmail('serverSuspendedAdmin', ownerEmail, {
          username: ownerName,
          serverName: server.name,
          reason: cleanReason || 'Compliance check',
          until: 'Until resolved',
          actionUrl: buildActionUrl(`/servers/${server.publicId}`),
        });
      if (deferEmail) enqueueBackgroundEmail(sendTask);
      else await sendTask();
    }
  } catch (err) {
    process.stderr.write(`[Compliance] doSuspend failed for ${server.publicId} (panelSuspended=${panelSuspended}): ${err.message}\n`);
    await writeAudit('system', 'server.compliance.suspend_failed', 'server', server.publicId, {
      serverName: server.name,
      panelServerId: server.panelServerId,
      panelSuspended,
      targetUserId: server.owner?.publicId,
      userId: server.owner?.publicId,
      reason: cleanReason,
      error: err.message,
      category: 'system_event',
      ...extraMeta,
    }).catch((audErr) => process.stderr.write(`[Compliance] audit error: ${audErr.message}\n`));
  }
}

async function doUnsuspend(server, options = {}) {
  const { throwOnError = false, extraSet = null, extraInc = null, source = 'compliance_job', deferEmail = false } = options;
  let panelUnsuspended = false;
  try {
    if (server.panelServerId) {
      await unsuspendServer(server.panelServerId);
      panelUnsuspended = true;
      if (server.owner?.pterodactylUserId) {
        try {
          await updateServerDetails(server.panelServerId, {
            name: server.name,
            user: server.owner.pterodactylUserId,
            description: '',
          });
        } catch (detailErr) {
          process.stderr.write(`[Compliance] doUnsuspend updateServerDetails failed for ${server.publicId}: ${detailErr.message}\n`);
        }
      }
    }

    const updateDoc = {
      $set: {
        status: 'active',
        suspended: false,
        suspendedAt: null,
        suspendedUntil: null,
        suspensionReason: null,
        ...(extraSet || {}),
      },
    };
    if (extraInc && Object.keys(extraInc).length > 0) {
      updateDoc.$inc = extraInc;
    }
    await Server.findByIdAndUpdate(server._id, updateDoc);
  } catch (err) {
    if (panelUnsuspended) {
      err.panelUnsuspended = true;
    }
    process.stderr.write(`[Compliance] doUnsuspend failed for ${server.publicId} (panelUnsuspended=${panelUnsuspended}): ${err.message}\n`);
    await writeAudit('system', 'server.unsuspend_failed', 'server', server.publicId, {
      serverName: server.name,
      panelServerId: server.panelServerId,
      panelUnsuspended,
      targetUserId: server.owner?.publicId,
      userId: server.owner?.publicId,
      error: err.message,
      category: 'system_event',
    }).catch((audErr) => process.stderr.write(`[Compliance] audit error: ${audErr.message}\n`));
    if (throwOnError) throw err;
    return;
  }

  const ownerPublicId = server.owner?.publicId;
  try {
    if (ownerPublicId) {
      await Promise.allSettled([
        invalidateServerCaches({ userId: ownerPublicId, publicServerId: server.publicId }),
        invalidateUserCaches(ownerPublicId),
        publishEvent(`user:${ownerPublicId}:servers`, { type: 'SERVER_ACTIVE', serverId: server.publicId }),
      ]);
    }
    await writeAudit('system', 'server.unsuspend', 'server', server.publicId, {
      serverName: server.name,
      panelServerId: server.panelServerId,
      targetUserId: ownerPublicId,
      userId: ownerPublicId,
      status: 'active',
      source,
      category: 'system_event',
      audience: 'both',
    }).catch((audErr) => process.stderr.write(`[Compliance] audit error: ${audErr.message}\n`));
    if (source !== 'admin_renewal') {
      const ownerDoc = server.owner?.email
        ? server.owner
        : (ownerPublicId ? await User.findOne({ publicId: ownerPublicId }).select('email username').lean() : null);
      if (ownerDoc?.email) {
        const sendTask = () => safeSendEmail('serverUnsuspended', ownerDoc.email, {
          username: ownerDoc.username || 'User',
          serverName: server.name,
          source: source === 'compliance_job' ? 'Automatic check' : String(source || 'System'),
          expiresAt: formatDateTimeUtc(extraSet?.['renewal.expiresAt'] || server.renewal?.expiresAt),
          actionUrl: buildActionUrl(`/servers/${server.publicId}`),
        });
        if (deferEmail) enqueueBackgroundEmail(sendTask);
        else await sendTask();
      }
    }
  } catch (postErr) {
    process.stderr.write(`[Compliance] doUnsuspend post-commit step failed for ${server.publicId}: ${postErr.message}\n`);
  }
}

module.exports = {
  buildUserResourcePool,
  doSuspend,
  doUnsuspend,
};
