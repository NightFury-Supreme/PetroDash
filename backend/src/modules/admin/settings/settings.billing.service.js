const Server = require('../../../models/Server');
const { getOrCreateSettings } = require('./settings.general.service');
const { clearSettingsCache } = require('../../../lib/settings');
const { getOrSetCache, deleteCache, deleteCachePattern } = require('../../../lib/redis');
const { bumpCacheVersion } = require('../../../utils/cacheVersion');
const { withLock } = require('../../../utils/lock');
const { writeAudit } = require('../../../middleware/audit');
const AppError = require('../../../utils/AppError');
const { getBillingConfig, normalizeBillingMode, roundCoins } = require('../../billing/billing.pricing');
const { recalculateHourlyRatesForFilter } = require('../../billing/billing.recalc');
const { flushPendingUsage } = require('../../billing/billing.metering');
const { MS_PER_HOUR } = require('../../billing/billing.renewal');

function diffSection(prev = {}, next = {}) {
  const diff = {};
  const keys = new Set([...Object.keys(prev || {}), ...Object.keys(next || {})]);
  for (const key of keys) {
    const a = prev?.[key];
    const b = next?.[key];
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      diff[key] = { old: a, new: b };
    }
  }
  return diff;
}

async function convertHourlyServersToClassic(nextRenewal) {
  const hourlyServers = await Server.find({ status: { $nin: ['deleting'] }, 'billing.mode': 'hourly' })
    .populate('owner', 'publicId coins')
    .populate('locationId', 'hourlyRate')
    .populate('eggId', 'hourlyRate')
    .lean();

  let converted = 0;
  const now = new Date();
  const initialExpiresAt = nextRenewal?.enabled
    ? new Date(now.getTime() + Math.max(1, Math.floor(Number(nextRenewal.intervalHours || 168))) * MS_PER_HOUR)
    : null;

  for (const srv of hourlyServers) {
    try {
      await withLock(`server:billing:${srv.publicId}`, 10000, async () => {
        const fresh = await Server.findById(srv._id)
          .populate('owner', 'publicId coins')
          .populate('locationId', 'hourlyRate')
          .populate('eggId', 'hourlyRate')
          .lean();
        if (!fresh || fresh.status === 'deleting' || fresh.billing?.mode !== 'hourly') return;
        await flushPendingUsage(fresh, { clearMeter: true, forceFlush: true, reason: 'mode_switch', now, lockHeld: true });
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
              'renewal.expiresAt': initialExpiresAt,
            },
          }
        );
        converted += 1;
      });
    } catch (srvErr) {
      process.stderr.write(`[BillingSettings] Skipped server ${srv.publicId} during classic conversion: ${srvErr?.message || srvErr}\n`);
    }
  }
  return converted;
}

async function getBillingSettings() {
  return getOrSetCache('admin:settings:billing', async () => {
    const settings = await getOrCreateSettings();
    return { billing: getBillingConfig(settings) };
  }, 30);
}

async function updateBillingSettings(data, req) {
  return withLock('admin:settings:lock', 15000, async () => {
    const settings = await getOrCreateSettings();
    const prevConfig = getBillingConfig(settings);
    const incoming = data.billing || data;

    const nextMode = incoming.mode !== undefined ? normalizeBillingMode(incoming.mode) : prevConfig.mode;
    const nextRates = { ...prevConfig.ratesPerHour, ...(incoming.ratesPerHour || {}) };
    const nextLimits = { ...prevConfig.limits, ...(incoming.limits || {}) };
    const rawTopUp = incoming.topUp || {};
    const nextPresets = Array.isArray(rawTopUp.presetAmounts)
      ? rawTopUp.presetAmounts.map((n) => roundCoins(Number(n))).filter((n) => Number.isFinite(n) && n > 0).slice(0, 8)
      : prevConfig.topUp.presetAmounts;
    const nextTopUp = {
      ...prevConfig.topUp,
      ...rawTopUp,
      presetAmounts: nextPresets.length > 0 ? nextPresets : prevConfig.topUp.presetAmounts,
    };
    const nextPlans = { ...prevConfig.plans, ...(incoming.plans || {}) };
    const nextRenewal = { ...prevConfig.renewal, ...(incoming.renewal || {}) };

    if (nextLimits.minMemoryMb > nextLimits.maxMemoryMb) {
      throw AppError.badRequest('Minimum memory cannot exceed maximum memory', 'ERR_SETTINGS_VALIDATION_FAILED');
    }
    if (nextLimits.minCpuPercent > nextLimits.maxCpuPercent) {
      throw AppError.badRequest('Minimum CPU cannot exceed maximum CPU', 'ERR_SETTINGS_VALIDATION_FAILED');
    }
    if (nextLimits.minDiskMb > nextLimits.maxDiskMb) {
      throw AppError.badRequest('Minimum disk cannot exceed maximum disk', 'ERR_SETTINGS_VALIDATION_FAILED');
    }
    if (nextTopUp.minAmount > nextTopUp.maxAmount) {
      throw AppError.badRequest('Minimum top-up amount cannot exceed maximum amount', 'ERR_SETTINGS_VALIDATION_FAILED');
    }

    settings.billing = {
      mode: nextMode,
      ratesPerHour: nextRates,
      limits: nextLimits,
      topUp: nextTopUp,
      plans: nextPlans,
      renewal: nextRenewal,
    };
    settings.markModified('billing');
    await settings.save();

    let convertedCount = 0;
    const ratesDiff = diffSection(prevConfig.ratesPerHour, nextRates);
    try {
      if (incoming.convertExistingServers === true && nextMode === 'hourly') {
        const convertFilter = { status: { $nin: ['deleting'] }, 'billing.mode': { $ne: 'hourly' } };
        convertedCount = await recalculateHourlyRatesForFilter(
          convertFilter,
          nextRates,
          { force: true, includeNonHourly: true, resetMetering: true, clearRenewal: true }
        );
      } else if (incoming.convertExistingServers === true && nextMode === 'classic') {
        convertedCount = await convertHourlyServersToClassic(nextRenewal);
      }

      if (nextMode === 'hourly' && Object.keys(ratesDiff).length > 0) {
        await recalculateHourlyRatesForFilter({}, nextRates, { force: true });
      }
    } finally {
      await clearSettingsCache();
      await Promise.allSettled([
        deleteCache('admin:settings:billing'),
        deleteCache('admin:settings'),
        deleteCache('api:config'),
        deleteCache('api:shop'),
        deleteCache('eggs:counts'),
        deleteCache('api:locations'),
        deleteCachePattern('api:plans:*'),
        bumpCacheVersion('api:servers:global'),
        deleteCachePattern('server:runtime:*'),
      ]);
    }

    const changes = {};
    if (prevConfig.mode !== nextMode) changes.mode = { old: prevConfig.mode, new: nextMode };
    if (Object.keys(ratesDiff).length > 0) changes.ratesPerHour = ratesDiff;
    const limitsDiff = diffSection(prevConfig.limits, nextLimits);
    if (Object.keys(limitsDiff).length > 0) changes.limits = limitsDiff;
    const topUpDiff = diffSection(prevConfig.topUp, nextTopUp);
    if (Object.keys(topUpDiff).length > 0) changes.topUp = topUpDiff;
    const plansDiff = diffSection(prevConfig.plans, nextPlans);
    if (Object.keys(plansDiff).length > 0) changes.plans = plansDiff;
    const renewalDiff = diffSection(prevConfig.renewal, nextRenewal);
    if (Object.keys(renewalDiff).length > 0) changes.renewal = renewalDiff;
    if (convertedCount > 0) changes.convertedServers = convertedCount;

    await writeAudit(req, 'admin.settings.update.billing', 'settings', 'billing', { changes, mode: nextMode, convertedCount });
    return {
      billing: getBillingConfig(settings),
      convertedCount,
    };
  }, 'ERR_OPERATION_IN_PROGRESS');
}

module.exports = {
  getBillingSettings,
  updateBillingSettings,
};
