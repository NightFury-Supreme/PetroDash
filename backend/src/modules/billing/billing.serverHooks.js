const Server = require('../../models/Server');
const User = require('../../models/User');
const { getSettings } = require('../../lib/settings');
const { withLock } = require('../../utils/lock');
const AppError = require('../../utils/AppError');
const {
  MIN_START_SECONDS,
  getBillingConfig,
  isServerHourlyMode,
  calculateHourlyRate,
  calculateMinimumStartCharge,
  validateServerBounds,
  recomputePrepaidAfterResize,
  roundCoins,
} = require('./billing.pricing');
const { debitUserCoinsAtomic, creditUserCoinsAtomic } = require('./billing.wallet');
const { flushPendingUsage } = require('./billing.metering');
const { writeBillingEventAudit } = require('./billing.audit');

async function prepareHourlyCreate({ user, name, limits, location = null, egg = null }) {
  const settings = await getSettings();
  const billingConfig = getBillingConfig(settings);
  if (billingConfig.mode !== 'hourly') return null;

  const violations = validateServerBounds(limits, billingConfig);
  if (Object.keys(violations).length > 0) {
    throw AppError.badRequest('Requested resources exceed allowed server bounds', 'ERR_SERVER_LIMIT_EXCEEDED', { violations });
  }

  const hourlyRate = calculateHourlyRate(limits, billingConfig.ratesPerHour, {
    locationHourlyRate: location?.hourlyRate || 0,
    eggHourlyRate: egg?.hourlyRate || 0,
  });
  const minCharge = calculateMinimumStartCharge(hourlyRate);
  if (minCharge > 0) {
    const debit = await debitUserCoinsAtomic({
      userId: user._id,
      amount: minCharge,
      type: 'server_create_charge',
      description: `Initial 1-minute start charge for ${name}`,
      meta: { serverName: name, hourlyRate },
    });
    if (!debit.ok) {
      throw AppError.badRequest(
        `Insufficient coins. At least ${minCharge} coins required to start (${hourlyRate} coins/hr).`,
        'ERR_INSUFFICIENT_COINS',
        { required: minCharge, available: roundCoins(user.coins || 0) }
      );
    }
    return {
      hourlyRate,
      charged: minCharge,
      balanceAfter: debit.balanceAfter,
      txId: debit.transaction?._id || null,
      billingDoc: {
        mode: 'hourly',
        hourlyRate,
        prepaidRunningSeconds: MIN_START_SECONDS,
        accruedRunningSeconds: 0,
        unbilledCoins: 0,
        lastMeteredAt: null,
        lastBilledAt: new Date(),
        totalCoinsCharged: minCharge,
      },
    };
  }

  return {
    hourlyRate: 0,
    charged: 0,
    txId: null,
    billingDoc: {
      mode: 'hourly',
      hourlyRate: 0,
      prepaidRunningSeconds: MIN_START_SECONDS,
      accruedRunningSeconds: 0,
      unbilledCoins: 0,
      lastMeteredAt: null,
      lastBilledAt: null,
      totalCoinsCharged: 0,
    },
  };
}

async function refundFailedHourlyCreate(userId, prep, serverName, userPublicId = null) {
  if (!prep || !prep.charged || prep.charged <= 0) return;
  const res = await creditUserCoinsAtomic({
    userId,
    amount: prep.charged,
    type: 'refund',
    description: `Refund: failed to create ${serverName}`,
    meta: { serverName },
  });
  await writeBillingEventAudit({
    userPublicId,
    serverPublicId: null,
    serverName,
    action: 'server.billing.refund',
    charged: -prep.charged,
    hourlyRate: prep.hourlyRate || 0,
    balanceAfter: res?.balanceAfter || 0,
    reason: 'create_failed',
  }).catch((err) => {
    process.stderr.write(`[BillingHooks] Refund audit failed for ${serverName}: ${err?.message || err}\n`);
  });
}

async function prepareHourlyResize({ user, server, newLimits, location = null, egg = null }) {
  if (!isServerHourlyMode(server)) return null;
  const settings = await getSettings();
  const billingConfig = getBillingConfig(settings);

  const violations = validateServerBounds(newLimits, billingConfig);
  if (Object.keys(violations).length > 0) {
    throw AppError.badRequest('Requested resources exceed allowed server bounds', 'ERR_SERVER_LIMIT_EXCEEDED', { violations });
  }

  return withLock(`server:billing:${server.publicId}`, 10000, async () => {
    const preFlushBilling = await Server.findById(server._id).select('billing.lastMeteredAt').lean();
    await flushPendingUsage(server, {
      ratesPerHour: billingConfig.ratesPerHour,
      clearMeter: !preFlushBilling?.billing?.lastMeteredAt,
      forceFlush: true,
      reason: 'resize',
      lockHeld: true,
    });

    const postFlushBilling = await Server.findById(server._id)
      .select('billing.hourlyRate billing.prepaidRunningSeconds')
      .lean();
    const oldRate = roundCoins(postFlushBilling?.billing?.hourlyRate ?? server.billing?.hourlyRate ?? 0);
    const newRate = calculateHourlyRate(newLimits, billingConfig.ratesPerHour, {
      locationHourlyRate: location?.hourlyRate ?? server.locationId?.hourlyRate ?? 0,
      eggHourlyRate: egg?.hourlyRate ?? server.eggId?.hourlyRate ?? 0,
    });

    if (newRate > oldRate && user?._id) {
      const minCharge = calculateMinimumStartCharge(newRate);
      const freshUser = await User.findById(user._id).select('coins').lean();
      const available = roundCoins(freshUser?.coins || 0);
      if (available < minCharge) {
        throw AppError.badRequest(
          `Insufficient coins to upgrade (${minCharge} coins required for 1 minute at ${newRate} coins/hr, ${available} available).`,
          'ERR_INSUFFICIENT_COINS',
          { required: minCharge, available }
        );
      }
    }

    const currentPrepaid = postFlushBilling?.billing?.prepaidRunningSeconds ?? server.billing?.prepaidRunningSeconds ?? 0;
    const nextPrepaid = recomputePrepaidAfterResize(currentPrepaid, oldRate, newRate);
    return { hourlyRate: newRate, prepaidRunningSeconds: nextPrepaid, oldRate };
  }, 'Billing operation in progress', 'ERR_OPERATION_IN_PROGRESS');
}

function formatServerBilling(server) {
  const b = server?.billing || {};
  const isHourly = isServerHourlyMode(server);
  return {
    mode: isHourly ? 'hourly' : 'classic',
    hourlyRate: isHourly ? roundCoins(b.hourlyRate || 0) : 0,
    locationHourlyRate: isHourly ? roundCoins(server?.locationId?.hourlyRate || 0) : 0,
    eggHourlyRate: isHourly ? roundCoins(server?.eggId?.hourlyRate || 0) : 0,
    prepaidRunningSeconds: isHourly ? Number(b.prepaidRunningSeconds || 0) : 0,
    accruedRunningSeconds: isHourly ? Number(b.accruedRunningSeconds || 0) : 0,
    unbilledCoins: isHourly ? roundCoins(b.unbilledCoins || 0) : 0,
    lastBilledAt: isHourly ? (b.lastBilledAt || null) : null,
    totalCoinsCharged: roundCoins(b.totalCoinsCharged || 0),
  };
}

module.exports = {
  prepareHourlyCreate,
  refundFailedHourlyCreate,
  prepareHourlyResize,
  formatServerBilling,
};
