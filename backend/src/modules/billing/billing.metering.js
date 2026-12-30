const mongoose = require('mongoose');
const Server = require('../../models/Server');
const User = require('../../models/User');
const { getSettings } = require('../../lib/settings');
const { publishEvent } = require('../../lib/redis');
const { withLock } = require('../../utils/lock');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const AppError = require('../../utils/AppError');
const {
  MAX_METER_DELTA_SECONDS,
  calculateHourlyRate,
  calculateMinimumStartCharge,
  calculateUsageCoins,
  isServerHourlyMode,
  isHourlyMode,
  isBillablePowerState,
  roundCoins,
  roundMicroCoins,
} = require('./billing.pricing');
const { debitHourlyUsageAtomic } = require('./billing.wallet');
const { recordBillingDebitAudit } = require('./billing.audit');
const { assertServerRenewalActive } = require('./billing.renewal');
const { convertServerBillingMode } = require('./billing.conversion');
const {
  chargeServerStartMinimum: chargeStartMinCore,
  refundStartMinimum,
} = require('./billing.startCharge');

const NON_BILLABLE_STATUSES = new Set(['queued', 'creating', 'reinstalling', 'suspended', 'error', 'deleting']);

function resolveRate(server, ratesPerHour) {
  if (server.billing?.hourlyRate !== undefined && server.billing?.hourlyRate !== null && Number(server.billing.hourlyRate) >= 0) {
    return roundCoins(server.billing.hourlyRate);
  }
  if (!ratesPerHour) return 0;
  return calculateHourlyRate(server.limits, ratesPerHour, {
    locationHourlyRate: server.locationId?.hourlyRate || 0,
    eggHourlyRate: server.eggId?.hourlyRate || 0,
  });
}

async function flushPendingUsageUnlocked(server, { now = new Date(), ratesPerHour = null, clearMeter = false, onInsufficientCoins = null, forceFlush = false, reason = 'hourly_usage' } = {}) {
  const fresh = await Server.findById(server._id)
    .populate('owner', 'publicId coins')
    .populate('locationId', 'hourlyRate')
    .populate('eggId', 'hourlyRate')
    .lean();
  if (!fresh || !isServerHourlyMode(fresh)) return { action: 'skip_mode', charged: 0 };

  const rate = resolveRate(fresh, ratesPerHour);
  const expectedLastMetered = fresh.billing?.lastMeteredAt ? new Date(fresh.billing.lastMeteredAt) : null;
  let elapsedSeconds = 0;
  if (expectedLastMetered) {
    const rawDelta = Math.floor((now.getTime() - expectedLastMetered.getTime()) / 1000);
    elapsedSeconds = Math.max(0, Math.min(rawDelta, MAX_METER_DELTA_SECONDS));
  }

  let prepaid = Math.max(0, Math.floor(Number(fresh.billing?.prepaidRunningSeconds || 0)));
  let unbilled = roundMicroCoins(Math.max(0, Number(fresh.billing?.unbilledCoins || 0)));
  let billableSeconds = 0;

  if (elapsedSeconds > 0) {
    if (prepaid > 0) {
      const usedFromPrepaid = Math.min(prepaid, elapsedSeconds);
      prepaid -= usedFromPrepaid;
      billableSeconds = elapsedSeconds - usedFromPrepaid;
    } else {
      billableSeconds = elapsedSeconds;
    }
  }

  if (billableSeconds > 0 && rate > 0) {
    unbilled = roundMicroCoins(unbilled + calculateUsageCoins(billableSeconds, rate));
  }

  const updateSet = {
    'billing.hourlyRate': rate,
    'billing.prepaidRunningSeconds': prepaid,
    'billing.unbilledCoins': unbilled,
    'billing.accruedRunningSeconds': 0,
    'billing.lastMeteredAt': clearMeter ? null : now,
  };
  const casFilter = { _id: fresh._id, 'billing.lastMeteredAt': expectedLastMetered };

  const wholeCharge = forceFlush
    ? roundCoins(unbilled)
    : Math.floor((unbilled + 1e-9) * 100) / 100;

  if (wholeCharge < 0.01) {
    if (rate > 0 && prepaid <= 0 && !clearMeter) {
      const ownerDoc = fresh.owner?.publicId
        ? fresh.owner
        : await User.findById(fresh.owner).select('_id publicId coins').lean();
      if (ownerDoc && roundCoins(ownerDoc.coins || 0) <= 0) {
        const res = await Server.updateOne(casFilter, { $set: { ...updateSet, 'billing.lastMeteredAt': null } });
        if (res.matchedCount === 0) return { action: 'skip_race', charged: 0 };
        if (typeof onInsufficientCoins === 'function') await onInsufficientCoins(fresh, ownerDoc);
        return { action: 'killed', charged: 0 };
      }
    }
    const res = await Server.updateOne(casFilter, { $set: updateSet });
    if (res.matchedCount === 0) return { action: 'skip_race', charged: 0 };
    return { action: 'metered', charged: 0, unbilled };
  }

  const ownerDoc = fresh.owner?.publicId
    ? fresh.owner
    : await User.findById(fresh.owner).select('_id publicId coins').lean();
  if (!ownerDoc) {
    await Server.updateOne(casFilter, { $set: updateSet });
    return { action: 'skip_owner_missing', charged: 0 };
  }

  const session = await mongoose.startSession();
  let txOutcome = null;
  try {
    await session.withTransaction(async () => {
      const meterClaim = await Server.updateOne(casFilter, { $set: updateSet }, { session });
      if (meterClaim.matchedCount === 0) {
        txOutcome = { raced: true };
        return;
      }

      const debit = await debitHourlyUsageAtomic({
        userId: ownerDoc._id,
        amount: wholeCharge,
        serverId: fresh._id,
        description: `Usage charge for ${fresh.name}`,
        meta: { serverPublicId: fresh.publicId, hourlyRate: rate },
        now,
        session,
      });

      const remainingUnbilled = debit.ok ? roundMicroCoins(Math.max(0, unbilled - wholeCharge)) : 0;
      const settleSet = { 'billing.unbilledCoins': remainingUnbilled };
      if (debit.charged > 0) settleSet['billing.lastBilledAt'] = now;
      if (debit.exhausted) settleSet['billing.lastMeteredAt'] = null;

      await Server.updateOne(
        { _id: fresh._id },
        {
          $set: settleSet,
          ...(debit.charged > 0 ? { $inc: { 'billing.totalCoinsCharged': debit.charged } } : {}),
        },
        { session }
      );

      txOutcome = { raced: false, debit, remainingUnbilled };
    });
  } finally {
    await session.endSession();
  }

  if (!txOutcome || txOutcome.raced) {
    return { action: 'skip_race', charged: 0 };
  }
  const { debit, remainingUnbilled } = txOutcome;

  await recordBillingDebitAudit({ server: fresh, ownerDoc, debit, rate, billableSeconds, reason, now });
  await invalidateUserCaches(ownerDoc.publicId);
  await publishEvent(`user:${ownerDoc.publicId}:servers`, {
    type: 'SERVER_UPDATED',
    serverId: fresh.publicId,
  });

  if (debit.exhausted) {
    if (typeof onInsufficientCoins === 'function') await onInsufficientCoins(fresh, ownerDoc);
    return { action: 'killed', charged: debit.charged, balanceAfter: 0 };
  }

  return { action: 'billed', charged: debit.charged, balanceAfter: debit.balanceAfter, unbilled: remainingUnbilled };
}

async function flushPendingUsage(server, options = {}) {
  if (!server || !isServerHourlyMode(server)) return { action: 'skip_mode', charged: 0 };
  if (options.lockHeld) return flushPendingUsageUnlocked(server, options);
  const key = `server:billing:${server.publicId || server._id}`;
  return withLock(key, 10000, () => flushPendingUsageUnlocked(server, options), 'Billing operation in progress', 'ERR_OPERATION_IN_PROGRESS');
}

async function meterAndBillServer(server, powerState, now = new Date(), ratesPerHour = null, onInsufficientCoins = null) {
  if (!isServerHourlyMode(server)) return { action: 'skip_mode' };
  if (NON_BILLABLE_STATUSES.has(String(server.status || '').toLowerCase()) || server.suspended) {
    return { action: 'skip_status' };
  }

  const billable = isBillablePowerState(powerState);
  if (!billable) {
    if (server.billing?.lastMeteredAt || Number(server.billing?.unbilledCoins || 0) >= 0.01) {
      return flushPendingUsage(server, { now, ratesPerHour, clearMeter: true, forceFlush: true, reason: 'power_stopped' });
    }
    return { action: 'paused' };
  }

  return flushPendingUsage(server, { now, ratesPerHour, clearMeter: false, onInsufficientCoins });
}

async function assertCanStartServer(server, signal) {
  const normalizedSignal = String(signal || '').toLowerCase();
  if (normalizedSignal !== 'start' && normalizedSignal !== 'restart') return;
  await assertServerRenewalActive(server);
  if (!isServerHourlyMode(server)) return;
  if (!isHourlyMode(await getSettings())) return;

  const prepaid = Math.max(0, Number(server.billing?.prepaidRunningSeconds || 0));
  const rate = resolveRate(server, null);
  if (prepaid > 0 || rate <= 0) return;

  const minCharge = calculateMinimumStartCharge(rate);
  const ownerId = server.owner?._id || server.owner;
  const owner = await User.findById(ownerId).select('coins').lean();
  const coins = roundCoins(owner?.coins || 0);
  if (coins < minCharge) {
    throw AppError.forbidden(
      `Insufficient coins to start server (at least ${minCharge} coins required to cover 1 minute at ${rate} coins/hr, ${coins} available).`,
      'ERR_INSUFFICIENT_COINS_TO_START'
    );
  }
}

function chargeServerStartMinimum(server, now = new Date(), options = {}) {
  return chargeStartMinCore(server, resolveRate, now, options);
}

module.exports = {
  flushPendingUsage,
  meterAndBillServer,
  assertCanStartServer,
  chargeServerStartMinimum,
  refundStartMinimum,
  convertServerBillingMode,
};
