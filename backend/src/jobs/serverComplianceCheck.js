'use strict';

const User = require('../models/User');
const Server = require('../models/Server');
const Location = require('../models/Location');
const Egg = require('../models/Egg');
const UserPlan = require('../models/UserPlan');
const { acquireLock, releaseLock } = require('../lib/redis');
const { buildUserResourcePool, doSuspend, doUnsuspend } = require('./serverComplianceUtils');
const { writeAudit } = require('../middleware/audit');
const { getSettings } = require('../lib/settings');
const { getBillingConfig } = require('../modules/billing/billing.pricing');

const LOCK_KEY = 'job:server_compliance';
const LOCK_TTL_MS = 10 * 60 * 1000;

async function handleExpiredTempBan(user, billingConfig) {
  await User.updateOne(
    { _id: user._id },
    { $set: { 'ban.isBanned': false, 'ban.until': null, 'ban.reason': '' } }
  );
  const now = new Date();
  const suspendedAccountServers = await Server.find({
    owner: user._id,
    status: 'suspended',
    suspensionReason: 'account_banned',
    panelServerId: { $exists: true, $ne: null },
  }).populate('owner', 'publicId pterodactylUserId coins');

  for (const server of suspendedAccountServers) {
    if (server.billing?.mode === 'hourly') {
      if (Number(server.owner?.coins || 0) <= 0) continue;
    } else if (billingConfig.renewal?.enabled && server.renewal?.expiresAt && new Date(server.renewal.expiresAt) <= now) {
      continue;
    }
    await doUnsuspend(server);
  }
}

async function runComplianceSweep() {
  const lockToken = await acquireLock(LOCK_KEY, LOCK_TTL_MS);
  if (!lockToken) return;

  try {
    process.stdout.write('[Compliance] Starting server compliance sweep...\n');
    const settings = await getSettings();
    const billingConfig = getBillingConfig(settings);
    const enforceQuotas = billingConfig.plans.autoSuspendOverQuota !== false;
    const gracePeriodHours = Math.max(0, Number(billingConfig.plans.gracePeriodHours || 0));

    const activeServers = await Server.find({
      status: 'active',
      panelServerId: { $exists: true, $ne: null },
      'billing.mode': { $ne: 'hourly' },
    })
      .populate('owner', 'publicId pterodactylUserId')
      .lean();

    if (activeServers.length === 0) return;

    const byOwner = {};
    for (const s of activeServers) {
      const ownerId = s.owner?.publicId;
      if (!ownerId) continue;
      if (!byOwner[ownerId]) byOwner[ownerId] = [];
      byOwner[ownerId].push(s);
    }

    const locationIds = [...new Set(activeServers.map((s) => s.locationId).filter(Boolean))];
    const eggIds = [...new Set(activeServers.map((s) => s.eggId).filter(Boolean))];
    const [locations, eggs] = await Promise.all([
      Location.find({ _id: { $in: locationIds } }).lean(),
      Egg.find({ _id: { $in: eggIds } }).lean(),
    ]);
    const locationMap = Object.fromEntries(locations.map((l) => [String(l._id), l]));
    const eggMap = Object.fromEntries(eggs.map((e) => [String(e._id), e]));

    let totalSuspended = 0;

    for (const [ownerId, servers] of Object.entries(byOwner)) {
      try {
        const result = await buildUserResourcePool(ownerId);
        if (!result) continue;
        const { user, pool, activePlans } = result;
        const suspendedIds = new Set();

        const isBanActive = Boolean(user.ban?.isBanned) && (!user.ban.until || new Date(user.ban.until) > new Date());
        if (isBanActive) {
          for (const server of servers) {
            await doSuspend(server, 'account_banned');
            totalSuspended += 1;
          }
          continue;
        }

        if (user.ban?.isBanned && user.ban.until && new Date(user.ban.until) <= new Date()) {
          await handleExpiredTempBan(user, billingConfig);
        }

        if (!enforceQuotas) continue;

        let inGrace = false;
        if (gracePeriodHours > 0) {
          const graceCutoff = new Date(Date.now() - gracePeriodHours * 3600 * 1000);
          inGrace = Boolean(
            await UserPlan.exists({
              userId: user._id,
              isLifetime: { $ne: true },
              expiresAt: { $gt: graceCutoff, $lte: new Date() },
            })
          );
        }

        const planTokens = new Set();
        for (const p of activePlans) {
          if (!p?.planId || typeof p.planId !== 'object') continue;
          if (p.planId.publicId) planTokens.add(String(p.planId.publicId));
          if (p.planId.name) planTokens.add(String(p.planId.name));
        }

        if (!inGrace && pool.serverSlots >= 0 && servers.length > pool.serverSlots) {
          const sorted = [...servers].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
          for (const server of sorted.slice(pool.serverSlots)) {
            await doSuspend(server, `server_slot_exceeded (limit: ${pool.serverSlots}, count: ${servers.length})`, {
              limit: pool.serverSlots,
              count: servers.length,
            });
            suspendedIds.add(String(server._id));
            totalSuspended += 1;
          }
        }

        const remainingForQuota = servers.filter((s) => !suspendedIds.has(String(s._id)));
        let usedDisk = 0;
        let usedMem = 0;
        let usedCpu = 0;
        let usedBackups = 0;
        let usedDbs = 0;
        let usedAlloc = 0;
        for (const s of remainingForQuota) {
          const l = s.limits || {};
          usedDisk += Number(l.diskMb || 0);
          usedMem += Number(l.memoryMb || 0);
          usedCpu += Number(l.cpuPercent || 0);
          usedBackups += Number(l.backups || 0);
          usedDbs += Number(l.databases || 0);
          usedAlloc += Number(l.allocations || 0);
        }

        const overDisk = usedDisk > pool.diskMb;
        const overMem = usedMem > pool.memoryMb;
        const overCpu = usedCpu > pool.cpuPercent;
        const overBackups = usedBackups > pool.backups;
        const overDbs = usedDbs > pool.databases;
        const overAlloc = usedAlloc > pool.allocations;

        if (!inGrace && (overDisk || overMem || overCpu || overBackups || overDbs || overAlloc)) {
          const sorted = [...remainingForQuota].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
          for (const server of sorted) {
            const stillOver =
              usedDisk > pool.diskMb ||
              usedMem > pool.memoryMb ||
              usedCpu > pool.cpuPercent ||
              usedBackups > pool.backups ||
              usedDbs > pool.databases ||
              usedAlloc > pool.allocations;
            if (!stillOver) break;
            const l = server.limits || {};
            usedDisk -= Number(l.diskMb || 0);
            usedMem -= Number(l.memoryMb || 0);
            usedCpu -= Number(l.cpuPercent || 0);
            usedBackups -= Number(l.backups || 0);
            usedDbs -= Number(l.databases || 0);
            usedAlloc -= Number(l.allocations || 0);
            await doSuspend(server, 'resource_overallocation', {
              overDisk,
              overMem,
              overCpu,
              overBackups,
              overDbs,
              overAlloc,
            });
            suspendedIds.add(String(server._id));
            totalSuspended += 1;
          }
        }

        const stillActive = servers.filter((s) => !suspendedIds.has(String(s._id)));
        for (const server of stillActive) {
          const location = locationMap[String(server.locationId)];
          if (location && Array.isArray(location.allowedPlans) && location.allowedPlans.length > 0) {
            if (!inGrace && !location.allowedPlans.some((ap) => planTokens.has(String(ap)))) {
              const locName = location.name || location.shortCode || String(server.locationId);
              await doSuspend(server, `unauthorized_location (${locName})`, { locationName: locName });
              suspendedIds.add(String(server._id));
              totalSuspended += 1;
              continue;
            }
          }
          const egg = eggMap[String(server.eggId)];
          if (egg && Array.isArray(egg.allowedPlans) && egg.allowedPlans.length > 0) {
            if (!inGrace && !egg.allowedPlans.some((ap) => planTokens.has(String(ap)))) {
              const eggName = egg.name || String(server.eggId);
              await doSuspend(server, `unauthorized_egg (${eggName})`, { eggName });
              suspendedIds.add(String(server._id));
              totalSuspended += 1;
            }
          }
        }
      } catch (err) {
        await writeAudit('system', 'system.compliance.owner_error', 'user', ownerId, {
          error: err.message,
          category: 'system_event',
        }).catch((audErr) => process.stderr.write(`[Compliance] audit error: ${audErr.message}\n`));
      }
    }

    process.stdout.write(`[Compliance] Sweep complete. Suspended ${totalSuspended} server(s).\n`);
  } catch (error) {
    await writeAudit('system', 'system.compliance.sweep_failed', 'compliance', 'compliance', {
      error: error.message,
      category: 'system_event',
    }).catch((audErr) => process.stderr.write(`[Compliance] audit error: ${audErr.message}\n`));
  } finally {
    await releaseLock(LOCK_KEY, lockToken);
  }
}

let complianceInterval = null;
const INTERVAL_MS = 30 * 60 * 1000;

function startComplianceJob() {
  if (complianceInterval) return;
  setTimeout(runComplianceSweep, 20000);
  complianceInterval = setInterval(runComplianceSweep, INTERVAL_MS);
  process.stdout.write('[Job] Started server compliance job (runs every 30 minutes)\n');
}

function stopComplianceJob() {
  if (complianceInterval) {
    clearInterval(complianceInterval);
    complianceInterval = null;
  }
}

module.exports = { runComplianceSweep, startComplianceJob, stopComplianceJob };
