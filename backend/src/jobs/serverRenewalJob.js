'use strict';

const Server = require('../models/Server');
const { getSettings } = require('../lib/settings');
const { acquireLock, releaseLock } = require('../lib/redis');
const { withLockRenewal } = require('../utils/lock');
const { writeAudit } = require('../middleware/audit');
const { getBillingConfig } = require('../modules/billing/billing.pricing');
const { MS_PER_HOUR, getPremiumOwnerIds, formatServerRenewal } = require('../modules/billing/billing.renewal');
const { killServerForExpiredRenewal } = require('../modules/billing/billing.lifecycle');
const { doSuspend, doUnsuspend } = require('./serverComplianceUtils');

const LOCK_KEY = 'job:server_renewal:lock';
const LOCK_TTL_MS = 60000;
const INTERVAL_MS = 15 * 1000;
let renewalInterval = null;

function buildRenewalSweepQuery(now, includeExemptUnsuspend) {
  const branches = [
    { 'renewal.expiresAt': { $lte: now }, status: 'active' },
    { 'renewal.expiresAt': null, status: 'active' },
  ];
  if (includeExemptUnsuspend) {
    branches.push({ status: 'suspended', suspensionReason: 'renewal_expired' });
  }
  return {
    'billing.mode': { $ne: 'hourly' },
    panelServerId: { $exists: true, $ne: null },
    $or: branches,
  };
}

async function runServerRenewalSweep() {
  const lockToken = await acquireLock(LOCK_KEY, LOCK_TTL_MS);
  if (!lockToken) return;

  try {
    await withLockRenewal(LOCK_KEY, lockToken, LOCK_TTL_MS, async () => {
      const settings = await getSettings();
      const billingConfig = getBillingConfig(settings);
      if (billingConfig.mode !== 'classic' || !billingConfig.renewal.enabled) return;

      const now = new Date();
      const query = buildRenewalSweepQuery(now, Boolean(billingConfig.renewal.exemptPremiumUsers));
      const servers = await Server.find(query)
        .select('_id publicId name identifier panelServerId owner billing renewal status suspended suspensionReason')
        .populate('owner', 'publicId pterodactylUserId ban email username')
        .lean();

      if (servers.length === 0) return;

      const ownerIds = servers.map((s) => s.owner?._id || s.owner).filter(Boolean);
      const premiumOwnerIds = billingConfig.renewal.exemptPremiumUsers
        ? await getPremiumOwnerIds(ownerIds, now)
        : new Set();

      const defaultNextExpiry = new Date(now.getTime() + billingConfig.renewal.intervalHours * MS_PER_HOUR);
      let killedCount = 0;
      let suspendedCount = 0;
      let unsuspendedCount = 0;

      for (const server of servers) {
        const ownerIdStr = String(server.owner?._id || server.owner || '');
        const isPremium = premiumOwnerIds.has(ownerIdStr);
        const ownerBan = server.owner?.ban;
        const isOwnerBanned = Boolean(ownerBan?.isBanned) && (!ownerBan.until || new Date(ownerBan.until) > now);

        if (billingConfig.renewal.exemptPremiumUsers && isPremium) {
          if (!isOwnerBanned && server.status === 'suspended' && server.suspensionReason === 'renewal_expired') {
            await doUnsuspend(server, { deferEmail: true });
            unsuspendedCount += 1;
          }
          continue;
        }

        if (server.status === 'suspended') continue;

        if (!server.renewal?.expiresAt) {
          await Server.updateOne(
            { _id: server._id, 'renewal.expiresAt': null },
            { $set: { 'renewal.expiresAt': defaultNextExpiry } }
          );
          continue;
        }

        const info = formatServerRenewal(server, billingConfig, isPremium, now);
        if (!info.isExpired) continue;

        const killRes = await killServerForExpiredRenewal(server, server.owner, {
          source: 'renewal_job',
          expiresAt: info.expiresAt,
        });
        if (killRes.killed) killedCount += 1;
        if (info.inGrace) continue;

        await doSuspend(server, 'renewal_expired', {
          source: 'renewal_job',
          expiresAt: info.expiresAt,
        }, { deferEmail: true });
        suspendedCount += 1;
      }

      if (killedCount > 0 || suspendedCount > 0 || unsuspendedCount > 0) {
        process.stdout.write(
          `[Renewal] Sweep complete. Killed=${killedCount}, Suspended=${suspendedCount}, Unsuspended=${unsuspendedCount}\n`
        );
      }
    });
  } catch (err) {
    process.stderr.write(`[Renewal] sweep error: ${err.message}\n`);
    await writeAudit('system', 'system.renewal.sweep_failed', 'billing', 'renewal', {
      error: err.message,
      category: 'system_event',
    }).catch((audErr) => process.stderr.write(`[Renewal] audit error: ${audErr.message}\n`));
  } finally {
    await releaseLock(LOCK_KEY, lockToken);
  }
}

let renewalStartupTimer = null;

function startServerRenewalJob() {
  if (renewalInterval || renewalStartupTimer) return;
  renewalStartupTimer = setTimeout(() => {
    renewalStartupTimer = null;
    runServerRenewalSweep();
  }, 5000);
  if (renewalStartupTimer.unref) renewalStartupTimer.unref();
  renewalInterval = setInterval(runServerRenewalSweep, INTERVAL_MS);
  if (renewalInterval.unref) renewalInterval.unref();
  process.stdout.write('[Job] Started server renewal job (runs every 15 seconds)\n');
}

function stopServerRenewalJob() {
  if (renewalStartupTimer) {
    clearTimeout(renewalStartupTimer);
    renewalStartupTimer = null;
  }
  if (renewalInterval) {
    clearInterval(renewalInterval);
    renewalInterval = null;
  }
}

module.exports = {
  buildRenewalSweepQuery,
  runServerRenewalSweep,
  startServerRenewalJob,
  stopServerRenewalJob,
};
