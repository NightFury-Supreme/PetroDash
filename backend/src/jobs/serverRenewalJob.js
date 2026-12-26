'use strict';

const Server = require('../models/Server');
const { getSettings } = require('../lib/settings');
const { acquireLock, releaseLock } = require('../lib/redis');
const { writeAudit } = require('../middleware/audit');
const { getBillingConfig } = require('../modules/billing/billing.pricing');
const { MS_PER_HOUR, getPremiumOwnerIds, formatServerRenewal } = require('../modules/billing/billing.renewal');
const { killServerForExpiredRenewal } = require('../modules/billing/billing.lifecycle');
const { doSuspend, doUnsuspend } = require('./serverComplianceUtils');

const LOCK_KEY = 'job:server_renewal:lock';
const LOCK_TTL_MS = 60000;
const INTERVAL_MS = 15 * 1000;
let renewalInterval = null;

async function runServerRenewalSweep() {
  const lockToken = await acquireLock(LOCK_KEY, LOCK_TTL_MS);
  if (!lockToken) return;

  try {
    const settings = await getSettings();
    const billingConfig = getBillingConfig(settings);
    if (billingConfig.mode !== 'classic' || !billingConfig.renewal.enabled) return;

    const now = new Date();
    const servers = await Server.find({
      status: { $in: ['active', 'suspended'] },
      'billing.mode': { $ne: 'hourly' },
      panelServerId: { $exists: true, $ne: null },
    }).populate('owner', 'publicId pterodactylUserId ban');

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
          await doUnsuspend(server);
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
      });
      suspendedCount += 1;
    }

    if (killedCount > 0 || suspendedCount > 0 || unsuspendedCount > 0) {
      process.stdout.write(
        `[Renewal] Sweep complete. Killed=${killedCount}, Suspended=${suspendedCount}, Unsuspended=${unsuspendedCount}\n`
      );
    }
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

function startServerRenewalJob() {
  if (renewalInterval) return;
  setTimeout(runServerRenewalSweep, 5000);
  renewalInterval = setInterval(runServerRenewalSweep, INTERVAL_MS);
  process.stdout.write('[Job] Started server renewal job (runs every 15 seconds)\n');
}

function stopServerRenewalJob() {
  if (renewalInterval) {
    clearInterval(renewalInterval);
    renewalInterval = null;
  }
}

module.exports = {
  runServerRenewalSweep,
  startServerRenewalJob,
  stopServerRenewalJob,
};
