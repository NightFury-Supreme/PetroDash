const { withCanonicalServerLock, performAdminServerDelete } = require('../servers/servers.admin.shared');
const { invalidateServerCaches } = require('../../../utils/serverCacheInvalidation');
const { publishEvent } = require('../../../lib/redis');
const { writeAudit } = require('../../../middleware/audit');
const { enqueueBackgroundEmail } = require('../../../lib/backgroundEmailQueue');
const { safeSendEmail, buildActionUrl } = require('../../../lib/emailNotifications');

const DEFAULT_INCLUDE_REASONS = Object.freeze({
  manual: true,
  renewalExpired: true,
  accountBanned: false,
  compliance: true,
});

const DEFAULT_SERVER_PURGE = Object.freeze({
  enabled: false,
  afterHours: 72,
  includeReasons: DEFAULT_INCLUDE_REASONS,
  notifyOwners: true,
  lastAutoPurgeAt: null,
  lastAutoPurgeCount: 0,
});

const COMPLIANCE_PREFIXES = [
  'insufficient_balance',
  'billing_',
  'resource_overallocation',
  'server_slot_exceeded',
  'unauthorized_location',
  'unauthorized_egg',
];

const MS_PER_HOUR = 60 * 60 * 1000;

function normalizePurgeConfig(raw) {
  const src = raw?.toObject ? raw.toObject() : (raw || {});
  const inc = src.includeReasons || {};
  const hours = Math.trunc(Number(src.afterHours));
  return {
    enabled: Boolean(src.enabled),
    afterHours: Number.isFinite(hours) && hours >= 1 ? Math.min(8760, hours) : DEFAULT_SERVER_PURGE.afterHours,
    includeReasons: {
      manual: inc.manual !== undefined ? Boolean(inc.manual) : DEFAULT_INCLUDE_REASONS.manual,
      renewalExpired: inc.renewalExpired !== undefined ? Boolean(inc.renewalExpired) : DEFAULT_INCLUDE_REASONS.renewalExpired,
      accountBanned: inc.accountBanned !== undefined ? Boolean(inc.accountBanned) : DEFAULT_INCLUDE_REASONS.accountBanned,
      compliance: inc.compliance !== undefined ? Boolean(inc.compliance) : DEFAULT_INCLUDE_REASONS.compliance,
    },
    notifyOwners: src.notifyOwners !== undefined ? Boolean(src.notifyOwners) : true,
    lastAutoPurgeAt: src.lastAutoPurgeAt ? new Date(src.lastAutoPurgeAt).toISOString() : null,
    lastAutoPurgeCount: Math.max(0, Math.trunc(Number(src.lastAutoPurgeCount || 0))),
  };
}

function classifySuspensionReason(reason) {
  const clean = String(reason || '').trim().toLowerCase();
  if (!clean) return 'manual';
  if (clean.startsWith('account_banned')) return 'accountBanned';
  if (clean.startsWith('renewal_expired')) return 'renewalExpired';
  if (COMPLIANCE_PREFIXES.some((p) => clean.startsWith(p))) return 'compliance';
  return 'manual';
}

function isServerEligibleForAutoPurge(server, config, nowMs) {
  if (!server || (server.status !== 'suspended' && server.suspended !== true)) return false;
  if (!server.suspendedAt) return false;
  const suspendedMs = new Date(server.suspendedAt).getTime();
  if (!Number.isFinite(suspendedMs)) return false;
  const reasonKey = classifySuspensionReason(server.suspensionReason);
  if (!config.includeReasons?.[reasonKey]) return false;
  const cutoffMs = suspendedMs + Number(config.afterHours) * MS_PER_HOUR;
  return nowMs >= cutoffMs;
}

function buildExpectedConfirmText(target) {
  return target === 'suspended' ? 'PURGE SUSPENDED' : 'PURGE ALL SERVERS';
}

async function executeServerForcePurge({ servers, req = null, reason, notifyOwners = true, source = 'manual_purge' }) {
  let deletedCount = 0;
  let failedCount = 0;
  let skippedCount = 0;
  let pendingPanelDeletions = 0;
  const failedServers = [];

  process.stdout.write(`[Purge] Starting ${source}: matched=${servers.length} reason="${reason}"\n`);

  for (const candidate of servers) {
    const publicId = candidate.publicId;
    try {
      const outcome = await withCanonicalServerLock(publicId, 15000, async () => {
        const result = await performAdminServerDelete({ server: candidate, isForce: true, req });
        return result || { pendingQueued: false };
      });
      if (outcome.pendingQueued) {
        pendingPanelDeletions += 1;
        process.stderr.write(
          `[Purge] Panel force-delete queued for retry on server=${publicId} panelId=${candidate.panelServerId ?? 'none'}\n`
        );
      }
      deletedCount += 1;
      process.stdout.write(
        `[Purge] Deleted server=${publicId} name="${candidate.name}" panelId=${candidate.panelServerId ?? 'none'} pendingPanel=${Boolean(outcome.pendingQueued)}\n`
      );

      const ownerId = candidate.owner?.publicId || null;
      const eggId = candidate.eggId?.publicId || null;
      const locationId = candidate.locationId?.publicId || null;

      if (ownerId) {
        await writeAudit(req?.user?.publicId || 'system', 'server.delete', 'server', publicId, {
          serverId: publicId,
          serverName: candidate.name,
          panelServerId: candidate.panelServerId,
          targetUserId: ownerId,
          source,
          reason,
          forced: true,
          category: 'user_activity',
          audience: 'both',
          actorRole: req?.user?.role || 'system',
          actorUsername: req?.user?.username || 'Automated Purge',
          performedByStaff: Boolean(req?.user),
        }).catch((audErr) => process.stderr.write(`[Purge] user audit failed for ${publicId}: ${audErr.message}\n`));
        await invalidateServerCaches({ userId: ownerId, publicServerId: publicId, eggId, locationId }).catch((cacheErr) => {
          process.stderr.write(`[Purge] cache clear failed for ${publicId}: ${cacheErr.message}\n`);
        });
        await publishEvent(`user:${ownerId}:servers`, { type: 'SERVER_DELETED', serverId: publicId }).catch((pubErr) => {
          process.stderr.write(`[Purge] event publish failed for ${publicId}: ${pubErr.message}\n`);
        });
      }

      await writeAudit(req || 'system', 'admin.server.purge', 'server', publicId, {
        serverId: publicId,
        serverName: candidate.name,
        ownerId,
        panelServerId: candidate.panelServerId,
        source,
        reason,
        forced: true,
        pendingPanelDeletion: Boolean(outcome.pendingQueued),
      }).catch((audErr) => process.stderr.write(`[Purge] admin audit failed for ${publicId}: ${audErr.message}\n`));

      if (notifyOwners && candidate.owner?.email) {
        const email = candidate.owner.email;
        const username = candidate.owner.username || 'User';
        const serverName = candidate.name;
        enqueueBackgroundEmail(() => safeSendEmail('serverDeletedByAdmin', email, {
          username,
          serverName,
          reason,
          actionUrl: buildActionUrl('/tickets'),
        }));
      }
    } catch (err) {
      if (
        err?.code === 'ERR_SERVER_CREATING'
        || err?.code === 'ERR_SERVER_REINSTALLING'
        || err?.code === 'ERR_SERVER_LOCKED'
        || err?.code === 'ERR_SERVER_NOT_FOUND'
      ) {
        skippedCount += 1;
        process.stdout.write(`[Purge] Skipped server=${publicId} name="${candidate.name}" code=${err.code}\n`);
        continue;
      }
      failedCount += 1;
      failedServers.push({
        publicId,
        name: candidate.name,
        error: err?.code || 'ERR_SERVER_DELETE_FAILED',
      });
      process.stderr.write(`[Purge] Failed server=${publicId} name="${candidate.name}": ${err?.message || err}\n`);
    }
  }

  process.stdout.write(
    `[Purge] Finished ${source}: deleted=${deletedCount} skipped=${skippedCount} failed=${failedCount} pendingPanel=${pendingPanelDeletions}\n`
  );
  return { deletedCount, failedCount, skippedCount, pendingPanelDeletions, failedServers };
}

module.exports = {
  DEFAULT_SERVER_PURGE,
  DEFAULT_INCLUDE_REASONS,
  MS_PER_HOUR,
  normalizePurgeConfig,
  classifySuspensionReason,
  isServerEligibleForAutoPurge,
  buildExpectedConfirmText,
  executeServerForcePurge,
};
