const Server = require('../../models/Server');
const User = require('../../models/User');
const clientApi = require('../../services/pterodactylClient');
const { deleteCache, publishEvent, acquireLock } = require('../../lib/redis');
const { invalidateServerCaches } = require('../../utils/serverCacheInvalidation');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const { writeAudit } = require('../../middleware/audit');
const { runtimeCacheKey, resolveIdentifier } = require('../server/server.runtime.helpers');
const { setTransientPowerState } = require('../server/server.powerState');
const { roundCoins, isBillablePowerState } = require('./billing.pricing');
const {
  flushPendingUsage,
  meterAndBillServer: meterAndBillCore,
  assertCanStartServer,
  chargeServerStartMinimum,
  refundStartMinimum,
  convertServerBillingMode,
} = require('./billing.metering');

async function executeSystemPowerSignal(server, owner, { signal, auditAction, auditFailedAction, reason, audience = 'admin', extraMeta = {} }) {
  const ownerDoc = owner?.publicId
    ? owner
    : await User.findById(server.owner).select('publicId coins').lean();

  let identifier = server.identifier || null;
  if (!identifier && server.panelServerId) {
    try {
      identifier = await resolveIdentifier(server);
    } catch (err) {
      process.stderr.write(`[BillingLifecycle] Failed to resolve identifier for ${server.publicId}: ${err?.message || err}\n`);
      identifier = null;
    }
  }

  if (identifier && clientApi.isClientApiConfigured()) {
    try {
      await clientApi.sendPowerAction(identifier, signal);
    } catch (panelErr) {
      await writeAudit('system', auditFailedAction, 'server', server.publicId, {
        serverName: server.name,
        targetUserId: ownerDoc?.publicId || null,
        error: panelErr.message,
        reason,
        category: 'system_event',
        ...extraMeta,
      }).catch((auditErr) => {
        process.stderr.write(`[BillingLifecycle] Failed audit write (${auditFailedAction}): ${auditErr?.message || auditErr}\n`);
      });
      return { ok: false, ownerDoc };
    }
  }

  await Promise.allSettled([
    deleteCache(runtimeCacheKey(server.publicId)),
    setTransientPowerState(server.publicId, signal),
  ]);

  if (ownerDoc?.publicId) {
    await Promise.allSettled([
      invalidateServerCaches({ userId: ownerDoc.publicId, publicServerId: server.publicId }),
      invalidateUserCaches(ownerDoc.publicId),
      publishEvent(`user:${ownerDoc.publicId}:servers`, {
        type: 'SERVER_POWER_ACTION',
        serverId: server.publicId,
        signal,
      }),
    ]);
  }

  await writeAudit('system', auditAction, 'server', server.publicId, {
    serverName: server.name,
    targetUserId: ownerDoc?.publicId || null,
    reason,
    category: 'system_event',
    audience,
    ...extraMeta,
  }).catch((auditErr) => {
    process.stderr.write(`[BillingLifecycle] Failed audit write (${auditAction}): ${auditErr?.message || auditErr}\n`);
  });

  return { ok: true, ownerDoc };
}

async function forceKillServerForCoins(server, owner) {
  const result = await executeSystemPowerSignal(server, owner, {
    signal: 'kill',
    auditAction: 'server.billing.killed',
    auditFailedAction: 'server.billing.kill_failed',
    reason: 'insufficient_coins',
    audience: 'both',
    extraMeta: { hourlyRate: roundCoins(server.billing?.hourlyRate || 0) },
  });
  if (!result.ok) return false;
  await Server.updateOne(
    { _id: server._id },
    { $set: { 'billing.lastMeteredAt': null } }
  );
  const ownerFull = await User.findById(server.owner).select('username email coins').lean();
  if (ownerFull?.email) {
    const { safeSendEmail, buildActionUrl } = require('../../lib/emailNotifications');
    await safeSendEmail('serverStoppedLowBalance', ownerFull.email, {
      username: ownerFull.username || 'User',
      serverName: server.name,
      balance: roundCoins(ownerFull.coins || 0),
      actionUrl: buildActionUrl('/shop'),
    });
  }
  return true;
}

async function killServerForExpiredRenewal(server, owner, extraMeta = {}) {
  const { skipStateCheck = false, observedState = null, ...auditMeta } = extraMeta;
  const lockToken = await acquireLock(`server:renewal:kill:${server.publicId}`, 10000);
  if (!lockToken) {
    return { killed: false, reason: 'deduped' };
  }
  const ownerDoc = owner?.publicId
    ? owner
    : await User.findById(server.owner).select('publicId').lean();
  let identifier = server.identifier || null;
  if (!identifier && server.panelServerId) {
    try {
      identifier = await resolveIdentifier(server);
    } catch (err) {
      process.stderr.write(`[BillingLifecycle] Resolve identifier failed for renewal kill ${server.publicId}: ${err?.message || err}\n`);
      identifier = null;
    }
  }
  if (!identifier || !clientApi.isClientApiConfigured()) {
    return { killed: false, reason: 'unavailable' };
  }
  let currentState = observedState ? String(observedState).toLowerCase() : null;
  if (!skipStateCheck) {
    try {
      const stats = await clientApi.getServerResources(identifier);
      currentState = String(stats?.currentState || '').toLowerCase();
    } catch (err) {
      await writeAudit('system', 'server.renewal.kill_failed', 'server', server.publicId, {
        serverName: server.name,
        targetUserId: ownerDoc?.publicId || null,
        error: err.message,
        reason: 'renewal_expired',
        category: 'system_event',
        ...auditMeta,
      }).catch((auditErr) => {
        process.stderr.write(`[BillingLifecycle] Renewal kill audit failed: ${auditErr?.message || auditErr}\n`);
      });
      return { killed: false, reason: 'panel_error' };
    }
  }
  if (!isBillablePowerState(currentState)) {
    return { killed: false, reason: 'already_stopped', currentState };
  }
  const result = await executeSystemPowerSignal(server, ownerDoc, {
    signal: 'kill',
    auditAction: 'server.renewal.killed',
    auditFailedAction: 'server.renewal.kill_failed',
    reason: 'renewal_expired',
    audience: 'both',
    extraMeta: { ...auditMeta, previousState: currentState },
  });
  return { killed: result.ok, reason: result.ok ? 'killed' : 'panel_error', currentState };
}

async function meterAndBillServer(server, powerState, now = new Date(), ratesPerHour = null) {
  return meterAndBillCore(server, powerState, now, ratesPerHour, forceKillServerForCoins);
}

module.exports = {
  forceKillServerForCoins,
  killServerForExpiredRenewal,
  flushPendingUsage,
  meterAndBillServer,
  assertCanStartServer,
  chargeServerStartMinimum,
  refundStartMinimum,
  convertServerBillingMode,
};
