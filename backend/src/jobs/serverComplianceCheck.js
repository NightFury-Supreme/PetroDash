'use strict';

const User = require('../models/User');
const Server = require('../models/Server');
const Location = require('../models/Location');
const Egg = require('../models/Egg');
const UserPlan = require('../models/UserPlan');
const { acquireLock, releaseLock, deleteCache } = require('../lib/redis');
const { withLockRenewal } = require('../utils/lock');
const { buildUserResourcePool, doSuspend, doUnsuspend } = require('./serverComplianceUtils');
const { writeAudit } = require('../middleware/audit');
const { getSettings } = require('../lib/settings');
const { getBillingConfig } = require('../modules/billing/billing.pricing');

const LOCK_KEY = 'job:server_compliance';
const LOCK_TTL_MS = 10 * 60 * 1000;

async function handleExpiredTempBan(user, billingConfig) {
  const now = new Date();
  const lifted = await User.updateOne(
    { _id: user._id, 'ban.isBanned': true, 'ban.until': { $ne: null, $lte: now } },
    { $set: { 'ban.isBanned': false, 'ban.until': null, 'ban.reason': '' } }
  );
  if (lifted.modifiedCount !== 1) return;
  if (user.publicId) {
    await deleteCache(`user:auth:${user.publicId}`).catch((err) => {
      process.stderr.write(`[Compliance] auth cache clear failed for ${user.publicId}: ${err?.message || err}\n`);
    });
  }
  const suspendedAccountServers = await Server.find({
    owner: user._id,
    status: 'suspended',
    suspensionReason: 'account_banned',
    panelServerId: { $exists: true, $ne: null },
  }).populate('owner', 'publicId pterodactylUserId coins email username').lean();

  for (const server of suspendedAccountServers) {
    if (server.billing?.mode === 'hourly') {
      if (Number(server.owner?.coins || 0) <= 0) continue;
    } else if (billingConfig.renewal?.enabled && server.renewal?.expiresAt && new Date(server.renewal.expiresAt) <= now) {
      continue;
    }
    await doUnsuspend(server, { deferEmail: true });
  }
}

async function loadGraceOwnerIdSet(ownerObjIds, gracePeriodHours, now) {
  if (gracePeriodHours <= 0 || ownerObjIds.length === 0) return new Set();
  const graceCutoff = new Date(now.getTime() - gracePeriodHours * 3600 * 1000);
  const docs = await UserPlan.find({
    userId: { $in: ownerObjIds },
    isLifetime: { $ne: true },
    expiresAt: { $gt: graceCutoff, $lte: now },
  }).select('userId').lean();
  return new Set(docs.map((d) => String(d.userId)));
}

async function enforceOwnerCompliance({ ownerId, servers, billingConfig, enforceQuotas, graceOwnerIds, locationMap, eggMap }) {
  const result = await buildUserResourcePool(ownerId);
  if (!result) return 0;
  const { user, pool, activePlans } = result;
  const suspendedIds = new Set();
  let suspendedCount = 0;

  const isBanActive = Boolean(user.ban?.isBanned) && (!user.ban.until || new Date(user.ban.until) > new Date());
  if (isBanActive) {
    for (const server of servers) {
      await doSuspend(server, 'account_banned', {}, { deferEmail: true });
      suspendedCount += 1;
    }
    return suspendedCount;
  }

  if (user.ban?.isBanned && user.ban.until && new Date(user.ban.until) <= new Date()) {
    await handleExpiredTempBan(user, billingConfig);
  }
  if (!enforceQuotas) return suspendedCount;

  const inGrace = graceOwnerIds.has(String(user._id));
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
      }, { deferEmail: true });
      suspendedIds.add(String(server._id));
      suspendedCount += 1;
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
        usedDisk > pool.diskMb || usedMem > pool.memoryMb || usedCpu > pool.cpuPercent ||
        usedBackups > pool.backups || usedDbs > pool.databases || usedAlloc > pool.allocations;
      if (!stillOver) break;
      const l = server.limits || {};
      usedDisk -= Number(l.diskMb || 0);
      usedMem -= Number(l.memoryMb || 0);
      usedCpu -= Number(l.cpuPercent || 0);
      usedBackups -= Number(l.backups || 0);
      usedDbs -= Number(l.databases || 0);
      usedAlloc -= Number(l.allocations || 0);
      await doSuspend(server, 'resource_overallocation', {
        overDisk, overMem, overCpu, overBackups, overDbs, overAlloc,
      }, { deferEmail: true });
      suspendedIds.add(String(server._id));
      suspendedCount += 1;
    }
  }

  if (inGrace) return suspendedCount;
  const stillActive = servers.filter((s) => !suspendedIds.has(String(s._id)));
  for (const server of stillActive) {
    const location = locationMap[String(server.locationId)];
    if (location && Array.isArray(location.allowedPlans) && location.allowedPlans.length > 0) {
      if (!location.allowedPlans.some((ap) => planTokens.has(String(ap)))) {
        const locName = location.name || location.shortCode || String(server.locationId);
        await doSuspend(server, `unauthorized_location (${locName})`, { locationName: locName }, { deferEmail: true });
        suspendedIds.add(String(server._id));
        suspendedCount += 1;
        continue;
      }
    }
    const egg = eggMap[String(server.eggId)];
    if (egg && Array.isArray(egg.allowedPlans) && egg.allowedPlans.length > 0) {
      if (!egg.allowedPlans.some((ap) => planTokens.has(String(ap)))) {
        const eggName = egg.name || String(server.eggId);
        await doSuspend(server, `unauthorized_egg (${eggName})`, { eggName }, { deferEmail: true });
        suspendedIds.add(String(server._id));
        suspendedCount += 1;
      }
    }
  }
  return suspendedCount;
}

async function runComplianceSweep() {
  const lockToken = await acquireLock(LOCK_KEY, LOCK_TTL_MS);
  if (!lockToken) return;

  try {
    await withLockRenewal(LOCK_KEY, lockToken, LOCK_TTL_MS, async () => {
      process.stdout.write('[Compliance] Starting server compliance sweep...\n');
      const settings = await getSettings();
      const billingConfig = getBillingConfig(settings);
      const enforceQuotas = billingConfig.plans.autoSuspendOverQuota !== false;
      const gracePeriodHours = Math.max(0, Number(billingConfig.plans.gracePeriodHours || 0));
      const now = new Date();

      const expiredBannedUsers = await User.find({
        'ban.isBanned': true,
        'ban.until': { $ne: null, $lte: now },
      }).select('_id publicId pterodactylUserId coins ban').lean();
      for (const bannedUser of expiredBannedUsers) {
        try {
          await handleExpiredTempBan(bannedUser, billingConfig);
        } catch (banErr) {
          await writeAudit('system', 'system.compliance.owner_error', 'user', bannedUser.publicId || String(bannedUser._id), {
            error: banErr.message,
            category: 'system_event',
          }).catch((audErr) => process.stderr.write(`[Compliance] audit error: ${audErr.message}\n`));
        }
      }

      const activeServers = await Server.find({
        status: 'active',
        panelServerId: { $exists: true, $ne: null },
        'billing.mode': { $ne: 'hourly' },
      })
        .populate('owner', 'publicId pterodactylUserId email username')
        .lean();

      if (activeServers.length === 0) return;

      const byOwner = {};
      const ownerObjIdMap = new Map();
      for (const s of activeServers) {
        const ownerId = s.owner?.publicId;
        if (!ownerId) continue;
        if (!byOwner[ownerId]) byOwner[ownerId] = [];
        byOwner[ownerId].push(s);
        if (s.owner?._id) ownerObjIdMap.set(String(s.owner._id), s.owner._id);
      }

      const locationIds = [...new Set(activeServers.map((s) => s.locationId).filter(Boolean))];
      const eggIds = [...new Set(activeServers.map((s) => s.eggId).filter(Boolean))];
      const [locations, eggs, graceOwnerIds] = await Promise.all([
        Location.find({ _id: { $in: locationIds } }).lean(),
        Egg.find({ _id: { $in: eggIds } }).lean(),
        loadGraceOwnerIdSet([...ownerObjIdMap.values()], gracePeriodHours, now),
      ]);
      const locationMap = Object.fromEntries(locations.map((l) => [String(l._id), l]));
      const eggMap = Object.fromEntries(eggs.map((e) => [String(e._id), e]));

      let totalSuspended = 0;
      for (const [ownerId, servers] of Object.entries(byOwner)) {
        try {
          totalSuspended += await enforceOwnerCompliance({
            ownerId,
            servers,
            billingConfig,
            enforceQuotas,
            graceOwnerIds,
            locationMap,
            eggMap,
          });
        } catch (err) {
          await writeAudit('system', 'system.compliance.owner_error', 'user', ownerId, {
            error: err.message,
            category: 'system_event',
          }).catch((audErr) => process.stderr.write(`[Compliance] audit error: ${audErr.message}\n`));
        }
      }

      process.stdout.write(`[Compliance] Sweep complete. Suspended ${totalSuspended} server(s).\n`);
    });
  } catch (error) {
    await writeAudit('system', 'system.compliance.sweep_failed', 'compliance', 'compliance', {
      error: error.message,
      category: 'system_event',
    }).catch((audErr) => process.stderr.write(`[Compliance] audit error: ${audErr.message}\n`));
  } finally {
    await releaseLock(LOCK_KEY, lockToken);
  }
}

let complianceStartupTimer = null;
let complianceInterval = null;
const INTERVAL_MS = 30 * 60 * 1000;

function startComplianceJob() {
  if (complianceInterval || complianceStartupTimer) return;
  complianceStartupTimer = setTimeout(() => {
    complianceStartupTimer = null;
    runComplianceSweep();
  }, 20000);
  if (complianceStartupTimer.unref) complianceStartupTimer.unref();
  complianceInterval = setInterval(runComplianceSweep, INTERVAL_MS);
  if (complianceInterval.unref) complianceInterval.unref();
  process.stdout.write('[Job] Started server compliance job (runs every 30 minutes)\n');
}

function stopComplianceJob() {
  if (complianceStartupTimer) {
    clearTimeout(complianceStartupTimer);
    complianceStartupTimer = null;
  }
  if (complianceInterval) {
    clearInterval(complianceInterval);
    complianceInterval = null;
  }
}

module.exports = { runComplianceSweep, startComplianceJob, stopComplianceJob };
