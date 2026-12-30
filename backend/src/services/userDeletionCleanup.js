const PendingDeletion = require('../models/PendingDeletion');
const { deleteServer: deletePanelServer, deletePanelUser } = require('./pterodactyl');
const clientApi = require('./pterodactylClient');
const { cancelProviderSubscription } = require('../modules/subscriptions/subscriptions.remote');
const { invalidateSubusersCache, normalizeEmail } = require('../modules/server/server.permissions');
const { disconnectSubuserClients } = require('../modules/server/server.wsHub');
const { invalidateServerCaches } = require('../utils/serverCacheInvalidation');
const { writeAudit } = require('../middleware/audit');

async function enqueuePendingDeletion(resourceType, panelId, logPrefix) {
  await PendingDeletion.create({ resourceType, panelId }).catch((pdErr) => {
    process.stderr.write(`[${logPrefix}] PendingDeletion ${resourceType} failed for ${panelId}: ${pdErr?.message || pdErr}\n`);
  });
}

async function cancelUserSubscriptions(subscriptions, publicUserId, logPrefix) {
  let pendingSubscriptionCancellations = 0;
  for (const sub of subscriptions) {
    if (!sub?.provider || !sub?.providerSubscriptionId) continue;
    try {
      await cancelProviderSubscription(sub.provider, sub.providerSubscriptionId, { atPeriodEnd: false });
    } catch (cancelErr) {
      pendingSubscriptionCancellations += 1;
      process.stderr.write(`[${logPrefix}] subscription cancel failed for ${sub.publicId} (${sub.provider}): ${cancelErr?.message || cancelErr}\n`);
      await writeAudit('system', 'subscription.cancel_failed', 'subscription', sub.publicId, {
        provider: sub.provider,
        providerSubscriptionId: sub.providerSubscriptionId,
        targetUserId: publicUserId,
        reason: 'user_deleted',
        error: cancelErr?.message || String(cancelErr),
        category: 'system_event',
      }).catch((audErr) => {
        process.stderr.write(`[${logPrefix}] subscription cancel audit failed: ${audErr?.message || audErr}\n`);
      });
    }
  }
  return pendingSubscriptionCancellations;
}

async function removeUserFromSubuserServers(subuserServers, emailsToScrub, logPrefix) {
  let pendingSubuserRemovals = 0;
  const emailSet = new Set(emailsToScrub.map(normalizeEmail).filter(Boolean));
  const clientReady = clientApi.isClientApiConfigured();

  for (const srv of subuserServers) {
    try {
      if (srv.identifier && emailSet.size > 0 && clientReady) {
        const subusers = await clientApi.listSubusers(srv.identifier);
        const matches = (Array.isArray(subusers) ? subusers : []).filter((entry) =>
          emailSet.has(normalizeEmail(entry?.email)) && entry?.uuid
        );
        for (const match of matches) {
          await clientApi.deleteSubuser(srv.identifier, match.uuid);
          disconnectSubuserClients(srv.publicId, match.uuid);
        }
        await invalidateSubusersCache(srv.identifier);
      }
    } catch (subErr) {
      pendingSubuserRemovals += 1;
      process.stderr.write(`[${logPrefix}] subuser removal failed for ${srv.publicId}: ${subErr?.message || subErr}\n`);
    } finally {
      await invalidateServerCaches({
        userId: srv.owner?.publicId || null,
        publicServerId: srv.publicId,
      }).catch((cacheErr) => {
        process.stderr.write(`[${logPrefix}] subuser cache invalidation failed for ${srv.publicId}: ${cacheErr?.message || cacheErr}\n`);
      });
    }
  }
  return pendingSubuserRemovals;
}

async function cleanupExternalResources(user, servers, subscriptions, subuserServers, emailsToScrub, logPrefix) {
  const [pendingSubscriptionCancellations, pendingSubuserRemovals] = await Promise.all([
    cancelUserSubscriptions(subscriptions, user.publicId, logPrefix),
    removeUserFromSubuserServers(subuserServers, emailsToScrub, logPrefix),
  ]);

  let pendingServerDeletions = 0;
  let pendingUserDeletion = false;

  for (const server of servers) {
    if (server.panelServerId) {
      try {
        await deletePanelServer(server.panelServerId);
      } catch (panelErr) {
        if (panelErr?.response?.status !== 404) {
          process.stderr.write(`[${logPrefix}] panel delete server failed for ${server.panelServerId}: ${panelErr?.message || panelErr}\n`);
          pendingServerDeletions += 1;
          await enqueuePendingDeletion('server', server.panelServerId, logPrefix);
        }
      }
    }
  }

  if (user.pterodactylUserId) {
    try {
      await deletePanelUser(user.pterodactylUserId);
    } catch (panelErr) {
      if (panelErr?.response?.status !== 404) {
        process.stderr.write(`[${logPrefix}] panel delete user failed for ${user.pterodactylUserId}: ${panelErr?.message || panelErr}\n`);
        pendingUserDeletion = true;
        await enqueuePendingDeletion('user', user.pterodactylUserId, logPrefix);
      }
    }
  }

  return {
    pendingServerDeletions,
    pendingUserDeletion,
    pendingSubscriptionCancellations,
    pendingSubuserRemovals,
  };
}

module.exports = { cleanupExternalResources };
