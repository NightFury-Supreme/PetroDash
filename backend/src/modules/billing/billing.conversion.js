const Server = require('../../models/Server');
const { getSettings } = require('../../lib/settings');
const { withLock } = require('../../utils/lock');
const AppError = require('../../utils/AppError');
const { calculateHourlyRate, getBillingConfig, isServerHourlyMode } = require('./billing.pricing');

const NON_CONVERTIBLE_STATUSES = new Set(['deleting', 'creating']);
const MS_PER_HOUR = 60 * 60 * 1000;

async function convertServerBillingMode(server, mode, ratesPerHour, extras = {}) {
  if (!server || !server.publicId) {
    throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
  }
  const { flushPendingUsage } = require('./billing.metering');
  const run = async () => {
    const fresh = await Server.findById(server._id)
      .populate('owner', 'publicId coins')
      .populate('locationId', 'hourlyRate')
      .populate('eggId', 'hourlyRate')
      .lean();
    if (!fresh) throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
    if (NON_CONVERTIBLE_STATUSES.has(String(fresh.status || '').toLowerCase())) {
      throw AppError.conflict('Server billing mode cannot be changed in its current state', 'ERR_SERVER_NOT_READY');
    }

    const currentMode = isServerHourlyMode(fresh) ? 'hourly' : 'classic';
    if (currentMode === mode) {
      return {
        mode: currentMode,
        hourlyRate: currentMode === 'hourly' ? Number(fresh.billing?.hourlyRate || 0) : 0,
        unchanged: true,
      };
    }

    if (mode === 'hourly') {
      const hourlyRate = calculateHourlyRate(fresh.limits, ratesPerHour, {
        locationHourlyRate: extras?.locationHourlyRate ?? fresh.locationId?.hourlyRate ?? 0,
        eggHourlyRate: extras?.eggHourlyRate ?? fresh.eggId?.hourlyRate ?? 0,
      });
      await Server.updateOne(
        { _id: fresh._id },
        {
          $set: {
            'billing.mode': 'hourly',
            'billing.hourlyRate': hourlyRate,
            'billing.prepaidRunningSeconds': 0,
            'billing.accruedRunningSeconds': 0,
            'billing.unbilledCoins': 0,
            'billing.lastMeteredAt': null,
            'renewal.expiresAt': null,
          },
        }
      );
      return { mode: 'hourly', hourlyRate };
    }

    await flushPendingUsage(fresh, { clearMeter: true, forceFlush: true, reason: 'mode_switch', lockHeld: true });
    const settings = await getSettings();
    const billingConfig = getBillingConfig(settings);
    const nextRenewalExpires = billingConfig.renewal.enabled
      ? new Date(Date.now() + Math.max(1, Math.floor(Number(billingConfig.renewal.intervalHours || 168))) * MS_PER_HOUR)
      : null;

    await Server.updateOne(
      { _id: fresh._id },
      {
        $set: {
          'billing.mode': 'classic',
          'billing.hourlyRate': 0,
          'billing.prepaidRunningSeconds': 0,
          'billing.accruedRunningSeconds': 0,
          'billing.unbilledCoins': 0,
          'billing.lastMeteredAt': null,
          'renewal.expiresAt': nextRenewalExpires,
        },
      }
    );
    return { mode: 'classic', hourlyRate: 0 };
  };

  if (extras?.lockHeld) {
    return run();
  }
  return withLock(`server:billing:${server.publicId}`, 15000, run, 'Billing operation in progress', 'ERR_OPERATION_IN_PROGRESS');
}

module.exports = { convertServerBillingMode };
