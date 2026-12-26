const Server = require('../../models/Server');
require('../../models/User');
require('../../models/Location');
require('../../models/Egg');
const { getSettings } = require('../../lib/settings');
const { deleteCachePattern } = require('../../lib/redis');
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

  const servers = await Server.find(query)
    .select('_id publicId name status owner limits locationId eggId billing')
    .populate('owner', 'publicId coins')
    .populate('locationId', 'hourlyRate')
    .populate('eggId', 'hourlyRate')
    .lean();

  if (servers.length === 0) return 0;

  for (const srv of servers) {
    if (srv.billing?.mode === 'hourly' && srv.billing?.lastMeteredAt) {
      await flushPendingUsage(srv, { clearMeter: false, forceFlush: true, reason: 'rate_change' });
    }
  }

  const ownerIds = new Set();
  const ops = servers.map((srv) => {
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
    return {
      updateOne: {
        filter: updateFilter,
        update: { $set: setDoc },
      },
    };
  });

  const bulkResult = await Server.bulkWrite(ops);
  await Promise.allSettled(
    [...ownerIds].map((id) => deleteCachePattern(`api:servers:${id}:*`))
  );
  return bulkResult.modifiedCount ?? servers.length;
}

module.exports = { recalculateHourlyRatesForFilter };
