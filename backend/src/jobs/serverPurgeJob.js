'use strict';

const Server = require('../models/Server');
const Settings = require('../models/Settings');
const { getSettings, clearSettingsCache } = require('../lib/settings');
const { acquireLock, releaseLock } = require('../lib/redis');
const { withLockRenewal } = require('../utils/lock');
const { writeAudit } = require('../middleware/audit');
const {
  normalizePurgeConfig,
  isServerEligibleForAutoPurge,
  executeServerForcePurge,
} = require('../modules/admin/settings/settings.purge.helpers');
const { PURGE_RUN_LOCK_KEY, PURGE_RUN_LOCK_TTL_MS } = require('../modules/admin/settings/settings.purge.service');

const INTERVAL_MS = 5 * 60 * 1000;
let purgeStartupTimer = null;
let purgeInterval = null;

async function runServerPurgeSweep() {
  const lockToken = await acquireLock(PURGE_RUN_LOCK_KEY, PURGE_RUN_LOCK_TTL_MS);
  if (!lockToken) return;

  try {
    await withLockRenewal(PURGE_RUN_LOCK_KEY, lockToken, PURGE_RUN_LOCK_TTL_MS, async () => {
      const settings = await getSettings();
      const config = normalizePurgeConfig(settings?.serverPurge);
      if (!config.enabled) return;

      const now = new Date();
      const backfill = await Server.updateMany(
        { $or: [{ status: 'suspended' }, { suspended: true }], suspendedAt: null },
        { $set: { suspendedAt: now } }
      );
      if (backfill.modifiedCount > 0) {
        process.stdout.write(`[ServerPurge] Backfilled suspendedAt for ${backfill.modifiedCount} legacy suspended server(s)\n`);
      }

      const suspendedServers = await Server.find({
        $or: [{ status: 'suspended' }, { suspended: true }],
      })
        .populate('owner', 'publicId email username')
        .populate('eggId', 'publicId')
        .populate('locationId', 'publicId')
        .lean();

      const nowMs = now.getTime();
      const eligible = suspendedServers.filter((s) => isServerEligibleForAutoPurge(s, config, nowMs));
      if (eligible.length === 0) return;

      const result = await executeServerForcePurge({
        servers: eligible,
        req: null,
        reason: 'Automatically purged after remaining suspended past the configured limit',
        notifyOwners: config.notifyOwners,
        source: 'auto_purge_job',
      });

      if (result.deletedCount > 0) {
        await Settings.updateOne(
          {},
          { $set: { 'serverPurge.lastAutoPurgeAt': now, 'serverPurge.lastAutoPurgeCount': result.deletedCount } }
        );
        await clearSettingsCache();
      }

      await writeAudit('system', 'system.server_purge.sweep', 'server', 'auto_purge', {
        matchedCount: eligible.length,
        deletedCount: result.deletedCount,
        failedCount: result.failedCount,
        skippedCount: result.skippedCount,
        pendingPanelDeletions: result.pendingPanelDeletions,
        failedServers: result.failedServers,
        category: 'system_event',
      }).catch((audErr) => process.stderr.write(`[ServerPurge] audit error: ${audErr.message}\n`));
    });
  } catch (err) {
    process.stderr.write(`[ServerPurge] sweep error: ${err?.message || err}\n`);
    await writeAudit('system', 'system.server_purge.sweep_failed', 'server', 'auto_purge', {
      error: err?.message || String(err),
      severity: 'ERROR',
      category: 'system_event',
    }).catch((audErr) => process.stderr.write(`[ServerPurge] failure audit error: ${audErr.message}\n`));
  } finally {
    await releaseLock(PURGE_RUN_LOCK_KEY, lockToken);
  }
}

function startServerPurgeJob() {
  if (purgeInterval || purgeStartupTimer) return;
  purgeStartupTimer = setTimeout(() => {
    purgeStartupTimer = null;
    runServerPurgeSweep();
  }, 35000);
  if (purgeStartupTimer.unref) purgeStartupTimer.unref();
  purgeInterval = setInterval(runServerPurgeSweep, INTERVAL_MS);
  if (purgeInterval.unref) purgeInterval.unref();
  process.stdout.write('[Job] Started suspended server auto-purge job (runs every 5 minutes)\n');
}

function stopServerPurgeJob() {
  if (purgeStartupTimer) {
    clearTimeout(purgeStartupTimer);
    purgeStartupTimer = null;
  }
  if (purgeInterval) {
    clearInterval(purgeInterval);
    purgeInterval = null;
  }
}

module.exports = {
  runServerPurgeSweep,
  startServerPurgeJob,
  stopServerPurgeJob,
};
