const Server = require('../../models/Server');
require('../../models/User');
require('../../models/Location');
require('../../models/Egg');
const { getSettings } = require('../../lib/settings');
const { bumpCacheVersions } = require('../../utils/cacheVersion');
const { withLock } = require('../../utils/lock');
const { getBillingConfig, calculateHourlyRate } = require('./billing.pricing');
const { flushPendingUsage } = require('./billing.metering');

async function recalculateHourlyRatesForFilter(filter = {}, ratesPerHour = null, options = {}) {
  const settings = ratesPerHour ? null : await getSettings();
  const billingConfig = settings ? getBillingConfig(settings) : null;
  if (billingConfig && billingConfig.mode !== 'hourly' && !options.force) {
    return 0;
  }

  const effectiveRates = ratesPerHour || billingConfig.ratesPerHour;
  const baseQuery = options.includeNonHourly ? { ...filter } : { 'billing.mode': 'hourly', ...filter };
  const query = baseQuery.status ? baseQuery : { status: { $nin: ['deleting'] }, ...baseQuery };

  const candidates = await Server.find(query)
    .select('_id publicId')
    .lean();

  if (candidates.length === 0) return 0;

  const ownerIds = new Set();
  let modifiedCount = 0;

  try {
    for (const candidate of candidates) {
      const lockKey = `server:billing:${candidate.publicId || candidate._id}`;
      try {
        const updated = await withLock(
          lockKey,
          10000,
          async () => {
            const srv = await Server.findById(candidate._id)
              .select('_id publicId name status owner limits locationId eggId billing')
              .populate('owner', 'publicId coins')
              .populate('locationId', 'hourlyRate')
              .populate('eggId', 'hourlyRate')
              .lean();
            if (!srv || srv.status === 'deleting') return 0;
            if (!options.includeNonHourly && srv.billing?.mode !== 'hourly') return 0;

            if (srv.billing?.mode === 'hourly' && srv.billing?.lastMeteredAt) {
              await flushPendingUsage(srv, { lockHeld: true, clearMeter: false, forceFlush: true, reason: 'rate_change' });
            }

            if (srv.owner?.publicId) ownerIds.add(srv.owner.publicId);
            const rate = calculateHourlyRate(srv.limits, effectiveRates, {
              locationHourlyRate: srv.locationId?.hourlyRate || 0,
              eggHourlyRate: srv.eggId?.hourlyRate || 0,
            });
            const setDoc = {
              'billing.mode': 'hourly',
              'billing.hourlyRate': rate,
            };
            if (options.resetMetering) {
              setDoc['billing.prepaidRunningSeconds'] = 0;
              setDoc['billing.accruedRunningSeconds'] = 0;
              setDoc['billing.lastMeteredAt'] = null;
            }
            if (options.clearRenewal) {
              setDoc['renewal.expiresAt'] = null;
            }
            const updateFilter = options.includeNonHourly
              ? { _id: srv._id, status: { $nin: ['deleting'] } }
              : { _id: srv._id, status: { $nin: ['deleting'] }, 'billing.mode': 'hourly' };
            const res = await Server.updateOne(updateFilter, { $set: setDoc });
            return res.modifiedCount || 0;
          },
          'Billing operation in progress',
          'ERR_OPERATION_IN_PROGRESS'
        );
        modifiedCount += updated;
      } catch (srvErr) {
        if (options.continueOnError !== false) {
          process.stderr.write(`[BillingRecalc] Skipped ${candidate.publicId}: ${srvErr?.message || srvErr}\n`);
          continue;
        }
        throw srvErr;
      }
    }
  } finally {
    if (ownerIds.size > 0) {
      await bumpCacheVersions([...ownerIds].map((id) => `api:servers:${id}`));
    }
  }
  return modifiedCount;
}

module.exports = { recalculateHourlyRatesForFilter };
