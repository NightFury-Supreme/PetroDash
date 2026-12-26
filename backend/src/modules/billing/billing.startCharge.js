const Server = require('../../models/Server');
const { getSettings } = require('../../lib/settings');
const { withLock } = require('../../utils/lock');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const AppError = require('../../utils/AppError');
const { MIN_START_SECONDS, isServerHourlyMode, isHourlyMode, calculateMinimumStartCharge, roundCoins } = require('./billing.pricing');
const { debitUserCoinsAtomic, creditUserCoinsAtomic } = require('./billing.wallet');
const { writeBillingEventAudit } = require('./billing.audit');

async function chargeServerStartMinimum(server, resolveRateFn, now = new Date(), options = {}) {
  const run = async () => {
    const fresh = await Server.findById(server._id)
      .populate('owner', 'publicId coins')
      .populate('locationId', 'hourlyRate')
      .populate('eggId', 'hourlyRate')
      .lean();
    if (!fresh || !isServerHourlyMode(fresh)) return { charged: 0, armedMeter: false };
    if (!isHourlyMode(await getSettings())) return { charged: 0, armedMeter: false };

    const prepaid = Math.max(0, Number(fresh.billing?.prepaidRunningSeconds || 0));
    const rate = resolveRateFn(fresh, null);
    if (fresh.billing?.lastMeteredAt) return { charged: 0, armedMeter: false };
    if (prepaid > 0 || rate <= 0) {
      const armed = await Server.updateOne(
        { _id: fresh._id, 'billing.lastMeteredAt': null },
        { $set: { 'billing.lastMeteredAt': now } }
      );
      return { charged: 0, armedMeter: armed.modifiedCount > 0 };
    }

    const minCharge = calculateMinimumStartCharge(rate);
    const ownerId = fresh.owner?._id || fresh.owner;
    const ownerPublicId = fresh.owner?.publicId || null;
    const debit = await debitUserCoinsAtomic({
      userId: ownerId,
      amount: minCharge,
      type: 'server_hourly_charge',
      serverId: fresh._id,
      description: `Minimum 1-minute start charge for ${fresh.name}`,
      meta: { serverPublicId: fresh.publicId, hourlyRate: rate, hourBucket: now.toISOString().slice(0, 13) },
    });

    if (!debit.ok) {
      throw AppError.forbidden(
        `Insufficient coins to start server (at least ${minCharge} coins required).`,
        'ERR_INSUFFICIENT_COINS_TO_START'
      );
    }

    const updated = await Server.updateOne(
      { _id: fresh._id, 'billing.lastMeteredAt': null },
      {
        $set: {
          'billing.prepaidRunningSeconds': MIN_START_SECONDS,
          'billing.lastMeteredAt': now,
          'billing.lastBilledAt': now,
        },
        $inc: { 'billing.totalCoinsCharged': minCharge },
      }
    );
    if (updated.matchedCount === 0) {
      await creditUserCoinsAtomic({
        userId: ownerId,
        amount: minCharge,
        type: 'refund',
        serverId: fresh._id,
        description: `Refund: duplicate start charge for ${fresh.name}`,
        meta: { serverPublicId: fresh.publicId },
      });
      return { charged: 0, armedMeter: false };
    }

    await writeBillingEventAudit({
      userPublicId: ownerPublicId,
      serverPublicId: fresh.publicId,
      serverName: fresh.name,
      action: 'server.billing.start_charge',
      charged: minCharge,
      hourlyRate: rate,
      balanceAfter: debit.balanceAfter,
      elapsedSeconds: MIN_START_SECONDS,
      reason: 'minimum_1min_start',
    }).catch((err) => {
      process.stderr.write(`[BillingMetering] Start charge audit failed for ${fresh.publicId}: ${err?.message || err}\n`);
    });
    if (ownerPublicId) await invalidateUserCaches(ownerPublicId);
    return { charged: minCharge, balanceAfter: debit.balanceAfter, armedMeter: true };
  };

  if (options.lockHeld) return run();
  const key = `server:billing:${server.publicId || server._id}`;
  return withLock(key, 10000, run, 'Billing operation in progress', 'ERR_OPERATION_IN_PROGRESS');
}

async function refundStartMinimum(server, chargeResult, reason = 'start_failed') {
  if (!server || !chargeResult) return;
  const run = async () => {
    const charged = roundCoins(Number(chargeResult.charged || 0));
    const ownerId = server.owner?._id || server.owner;
    const ownerPublicId = server.owner?.publicId || null;
    if (chargeResult.armedMeter) {
      const update = { $set: { 'billing.lastMeteredAt': null } };
      if (charged > 0) {
        update.$set['billing.prepaidRunningSeconds'] = 0;
        update.$inc = { 'billing.totalCoinsCharged': -charged };
      }
      await Server.updateOne({ _id: server._id }, update);
    }
    if (charged > 0 && ownerId) {
      const res = await creditUserCoinsAtomic({
        userId: ownerId,
        amount: charged,
        type: 'refund',
        serverId: server._id,
        description: `Refund: failed start for ${server.name}`,
        meta: { serverPublicId: server.publicId, reason },
      });
      await writeBillingEventAudit({
        userPublicId: ownerPublicId,
        serverPublicId: server.publicId,
        serverName: server.name,
        action: 'server.billing.refund',
        charged: -charged,
        hourlyRate: roundCoins(server.billing?.hourlyRate || 0),
        balanceAfter: res?.balanceAfter || 0,
        reason,
      }).catch((err) => {
        process.stderr.write(`[BillingMetering] Refund audit failed for ${server.publicId}: ${err?.message || err}\n`);
      });
      if (ownerPublicId) await invalidateUserCaches(ownerPublicId);
    }
  };
  await withLock(`server:billing:${server.publicId || server._id}`, 10000, run).catch((err) => {
    process.stderr.write(`[BillingMetering] Start refund failed for ${server.publicId}: ${err?.message || err}\n`);
  });
}

module.exports = {
  chargeServerStartMinimum,
  refundStartMinimum,
};
