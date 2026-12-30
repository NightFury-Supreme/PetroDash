const Server = require('../../../models/Server');
const User = require('../../../models/User');
const { withEntityLock } = require('../../../lib/entityLock');
const { getSettings } = require('../../../lib/settings');
const { getServer: getPanelServer, updateServerBuild, updateServerDetails, forceDeleteServer } = require('../../../services/pterodactyl');
const { calculateUserTotalResources } = require('../../../utils/resourceCalculator');
const { pickAllowedFields, computeFieldDiffs, toSafeString } = require('../../../utils/safeFields');
const { writeAudit } = require('../../../middleware/audit');
const AppError = require('../../../utils/AppError');
const { getBillingConfig, isServerHourlyMode, calculateHourlyRate, recomputePrepaidAfterResize, roundCoins } = require('../../billing/billing.pricing');
const { flushPendingUsage } = require('../../billing/billing.metering');
const { creditUserCoinsAtomic } = require('../../billing/billing.wallet');
const { writeBillingEventAudit } = require('../../billing/billing.audit');

const SERVER_LIMIT_KEYS = ['diskMb', 'memoryMb', 'cpuPercent', 'backups', 'databases', 'allocations'];

function withCanonicalServerLock(rawId, ttlMs, fn) {
  return withEntityLock(Server, rawId, 'server', ttlMs, fn, {
    notFoundMessage: 'Server not found',
    notFoundCode: 'ERR_SERVER_NOT_FOUND',
    errorMessage: 'Server operation already in progress',
    errorCode: 'ERR_SERVER_LOCKED',
    statusCode: 409,
  });
}

function guardServerStatusForEdit(server) {
  const status = String(server?.status || '').toLowerCase();
  if (status === 'reinstalling') throw AppError.conflict('Server is reinstalling. Please try again later.', 'ERR_SERVER_REINSTALLING');
  if (status === 'creating') throw AppError.forbidden('Cannot edit creating server', 'ERR_SERVER_CREATING');
  if (status === 'deleting') throw AppError.conflict('Server is being deleted', 'ERR_SERVER_DELETING');
  if (status === 'suspended' || server?.suspended === true) throw AppError.badRequest('Cannot edit suspended server', 'ERR_SERVER_SUSPENDED');
}

function guardServerStatusForDelete(server) {
  const status = String(server?.status || '').toLowerCase();
  if (status === 'reinstalling') throw AppError.conflict('Server is reinstalling. Please try again later.', 'ERR_SERVER_REINSTALLING');
  if (status === 'creating') throw AppError.forbidden('Cannot delete creating server', 'ERR_SERVER_CREATING');
}

function extractPanelBuildFields(panelAttrs, locationPlatform = null) {
  const limits = panelAttrs?.limits || panelAttrs?.build || {};
  const allocation = panelAttrs?.allocation || panelAttrs?.relationships?.allocation?.attributes?.id || 0;
  const swap = Number.isFinite(Number(limits.swap)) ? Number(limits.swap) : Number(locationPlatform?.swapMb ?? 0);
  const io = Number.isFinite(Number(limits.io)) ? Number(limits.io) : Number(locationPlatform?.blockIoWeight ?? 500);
  const rawThreads = limits.threads !== undefined ? limits.threads : locationPlatform?.cpuPinning;
  return { allocation, swap, io, threads: rawThreads !== undefined && rawThreads !== '' ? rawThreads : undefined };
}

async function assertClassicQuotaForAdminEdit(owner, server, newLimits) {
  const { totalResources: userLimits } = await calculateUserTotalResources(owner);
  const others = await Server.find({ owner: owner._id, _id: { $ne: server._id } }).select('limits').lean();
  const used = others.reduce(
    (acc, s) => {
      const l = s.limits || {};
      for (const k of SERVER_LIMIT_KEYS) acc[k] += Number(l[k]) || 0;
      return acc;
    },
    { diskMb: 0, memoryMb: 0, cpuPercent: 0, backups: 0, databases: 0, allocations: 0 }
  );
  const remaining = Object.fromEntries(SERVER_LIMIT_KEYS.map((k) => [k, Math.max(0, Number(userLimits[k] || 0) - used[k])]));
  const violations = {};
  if (newLimits.diskMb > remaining.diskMb) violations.diskMb = `Exceeds remaining disk (${remaining.diskMb} MB)`;
  if (newLimits.memoryMb > remaining.memoryMb) violations.memoryMb = `Exceeds remaining memory (${remaining.memoryMb} MB)`;
  if (newLimits.cpuPercent > remaining.cpuPercent) violations.cpuPercent = `Exceeds remaining CPU (${remaining.cpuPercent}%)`;
  if (newLimits.backups > remaining.backups) violations.backups = `Exceeds remaining backups (${remaining.backups})`;
  if (newLimits.databases > remaining.databases) violations.databases = `Exceeds remaining databases (${remaining.databases})`;
  if (newLimits.allocations > remaining.allocations) violations.allocations = `Exceeds remaining allocations (${remaining.allocations})`;
  if (Object.keys(violations).length > 0) {
    throw new AppError('Requested resources exceed limits', 400, 'ERR_RESOURCES_EXCEEDED', { violations, remaining, limits: userLimits });
  }
}

async function applyHourlyRateOnSync(server, updatedLimits) {
  if (!isServerHourlyMode(server)) return null;
  const billingConfig = getBillingConfig(await getSettings());
  return calculateHourlyRate(updatedLimits, billingConfig.ratesPerHour, {
    locationHourlyRate: server.locationId?.hourlyRate || 0,
    eggHourlyRate: server.eggId?.hourlyRate || 0,
  });
}

async function flushHourlyBeforeDelete(server, req = null) {
  if (!isServerHourlyMode(server)) return;
  try {
    await flushPendingUsage(server, { clearMeter: true, forceFlush: true, reason: 'admin_delete' });
  } catch (flushErr) {
    process.stderr.write(`[servers.admin.shared] flushPendingUsage on delete failed for ${server.publicId}: ${flushErr?.message || flushErr}\n`);
    await writeAudit(req, 'admin.server.delete_flush_error', 'server', server.publicId, { error: flushErr?.code || 'ERR_FLUSH_FAILED' }).catch((auditErr) => {
      process.stderr.write(`[servers.admin.shared] flush audit failed: ${auditErr?.message || auditErr}\n`);
    });
  }
}

async function refundQueuedHourlyCharge(server, { session = null, skipAudit = false } = {}) {
  if (!isServerHourlyMode(server) || server.panelServerId) return 0;
  const totalCharged = roundCoins(server.billing?.totalCoinsCharged || 0);
  const ownerId = server.owner?._id || server.owner;
  if (totalCharged <= 0 || !ownerId) return 0;
  const res = await creditUserCoinsAtomic({
    userId: ownerId,
    amount: totalCharged,
    type: 'refund',
    serverId: server._id,
    description: `Refund: cleared queued server ${server.name}`,
    meta: { serverPublicId: server.publicId, reason: 'queue_clear' },
    session,
  });
  if (!skipAudit) {
    await writeBillingEventAudit({
      userPublicId: server.owner?.publicId || null,
      serverPublicId: server.publicId,
      serverName: server.name,
      action: 'server.billing.refund',
      charged: -totalCharged,
      hourlyRate: roundCoins(server.billing?.hourlyRate || 0),
      balanceAfter: res?.balanceAfter || 0,
      reason: 'queue_clear',
    }).catch((auditErr) => {
      process.stderr.write(`[servers.admin.shared] refund audit failed: ${auditErr?.message || auditErr}\n`);
    });
  }
  return totalCharged;
}

async function performAdminServerUpdate({ server, ownerDoc = null, limitsInput = null, nameInput = undefined, enforceClassicQuota = false }) {
  guardServerStatusForEdit(server);
  let panelAttrs = null;
  if (server.panelServerId) {
    try {
      const panelResponse = await getPanelServer(server.panelServerId);
      panelAttrs = panelResponse?.attributes || panelResponse;
    } catch (panelErr) {
      process.stderr.write(`[servers.admin.shared] getPanelServer failed for ${server.publicId}: ${panelErr?.message || panelErr}\n`);
      throw AppError.badRequest('Cannot edit unreachable server', 'ERR_SERVER_UNREACHABLE');
    }
    if (panelAttrs?.suspended === true || panelAttrs?.suspended === 1) {
      throw AppError.badRequest('Cannot edit suspended server', 'ERR_SERVER_SUSPENDED');
    }
  }

  const oldName = server.name;
  const oldLimits = pickAllowedFields(server.limits || {}, SERVER_LIMIT_KEYS);
  const hourlyMode = isServerHourlyMode(server);
  const cleanName = nameInput !== undefined ? toSafeString(nameInput).trim() : undefined;
  let nextLimits = null;
  let hourlyResize = null;

  if (limitsInput) {
    const picked = Object.fromEntries(Object.entries(pickAllowedFields(limitsInput, SERVER_LIMIT_KEYS)).map(([k, v]) => [k, Number(v)]));
    nextLimits = { ...oldLimits, ...picked };
    if (!hourlyMode && enforceClassicQuota && ownerDoc) await assertClassicQuotaForAdminEdit(ownerDoc, server, nextLimits);
    if (hourlyMode) {
      const billingConfig = getBillingConfig(await getSettings());
      await flushPendingUsage(server, { ratesPerHour: billingConfig.ratesPerHour, clearMeter: !server.billing?.lastMeteredAt, forceFlush: true, reason: 'admin_resize' });
      const postFlushBilling = await Server.findById(server._id).select('billing.hourlyRate billing.prepaidRunningSeconds').lean();
      const oldRate = roundCoins(postFlushBilling?.billing?.hourlyRate ?? server.billing?.hourlyRate ?? 0);
      const newRate = calculateHourlyRate(nextLimits, billingConfig.ratesPerHour, {
        locationHourlyRate: server.locationId?.hourlyRate || 0,
        eggHourlyRate: server.eggId?.hourlyRate || 0,
      });
      const currentPrepaid = postFlushBilling?.billing?.prepaidRunningSeconds ?? server.billing?.prepaidRunningSeconds ?? 0;
      const nextPrepaid = newRate === 0 ? 0 : recomputePrepaidAfterResize(currentPrepaid, oldRate, newRate);
      hourlyResize = { oldRate, newRate, nextPrepaid };
    }
  }

  if (cleanName && cleanName !== server.name && server.panelServerId) {
    const resolvedOwner = ownerDoc || await User.findById(server.owner?._id || server.owner).select('pterodactylUserId').lean();
    if (resolvedOwner?.pterodactylUserId) {
      try {
        await updateServerDetails(server.panelServerId, { name: cleanName, user: resolvedOwner.pterodactylUserId });
        server.name = cleanName;
      } catch (renameErr) {
        process.stderr.write(`[servers.admin.shared] rename failed for ${server.publicId}: ${renameErr?.message || renameErr}\n`);
        throw AppError.badRequest('Panel rename failed', 'ERR_PANEL_RENAME_FAILED');
      }
    }
  } else if (cleanName && cleanName !== server.name) {
    server.name = cleanName;
  }

  if (nextLimits) {
    if (server.panelServerId) {
      const build = extractPanelBuildFields(panelAttrs, server.locationId?.platform);
      try {
        await updateServerBuild(server.panelServerId, {
          allocation: build.allocation,
          memory: nextLimits.memoryMb,
          swap: build.swap,
          disk: nextLimits.diskMb,
          io: build.io,
          cpu: nextLimits.cpuPercent,
          threads: build.threads,
          databases: nextLimits.databases,
          allocations: nextLimits.allocations,
          backups: nextLimits.backups,
        });
      } catch (buildErr) {
        process.stderr.write(`[servers.admin.shared] build update failed for ${server.publicId}: ${buildErr?.message || buildErr}\n`);
        throw AppError.badRequest('Panel update failed', 'ERR_PANEL_UPDATE_FAILED');
      }
    }
    server.limits = nextLimits;
    if (hourlyResize) {
      server.billing = server.billing || {};
      server.billing.hourlyRate = hourlyResize.newRate;
      server.billing.prepaidRunningSeconds = hourlyResize.nextPrepaid;
    }
  }

  await server.save();
  const changes = {};
  if (server.name !== oldName) changes.name = { old: oldName, new: server.name };
  if (nextLimits) Object.assign(changes, computeFieldDiffs(nextLimits, oldLimits, nextLimits, SERVER_LIMIT_KEYS));
  if (hourlyResize && hourlyResize.oldRate !== hourlyResize.newRate) changes['billing.hourlyRate'] = { old: hourlyResize.oldRate, new: hourlyResize.newRate };
  return { server, changes };
}

async function performAdminServerDelete({ server, isForce = true, req = null }) {
  guardServerStatusForDelete(server);
  await flushHourlyBeforeDelete(server, req);
  let pendingQueued = false;
  if (server.panelServerId) {
    try {
      await forceDeleteServer(server.panelServerId);
    } catch (panelError) {
      if (panelError?.response?.status !== 404) {
        const PendingDeletion = require('../../../models/PendingDeletion');
        await PendingDeletion.create({ resourceType: 'server', panelId: server.panelServerId }).catch((pdErr) => {
          process.stderr.write(`[servers.admin.shared] PendingDeletion create failed: ${pdErr?.message || pdErr}\n`);
        });
        pendingQueued = true;
        if (!isForce) throw AppError.badRequest('Panel deletion failed', 'ERR_PANEL_DELETION_FAILED');
        await writeAudit(req, 'admin.server.force_delete_panel_error', 'server', server.publicId, { panelServerId: server.panelServerId, error: 'ERR_PANEL_DELETION_FAILED' }).catch((auditErr) => {
          process.stderr.write(`[servers.admin.shared] force_delete audit failed: ${auditErr?.message || auditErr}\n`);
        });
      }
    }
  }
  await Server.deleteOne({ _id: server._id });
  return { pendingQueued };
}

module.exports = {
  SERVER_LIMIT_KEYS,
  withCanonicalServerLock,
  applyHourlyRateOnSync,
  refundQueuedHourlyCharge,
  performAdminServerUpdate,
  performAdminServerDelete,
};
