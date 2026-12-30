const User = require('../../models/User');
const Server = require('../../models/Server');
const UserPlan = require('../../models/UserPlan');
const Location = require('../../models/Location');
const Egg = require('../../models/Egg');
const CoinTransaction = require('../../models/CoinTransaction');
const { getSettings } = require('../../lib/settings');
const { getOrSetCache } = require('../../lib/redis');
const { getCacheVersions } = require('../../utils/cacheVersion');
const { invalidateServerCaches } = require('../../utils/serverCacheInvalidation');
const { buildIdFilter } = require('../../utils/publicId');
const AppError = require('../../utils/AppError');
const {
  roundCoins,
  getBillingConfig,
  isServerHourlyMode,
  calculateRateBreakdown,
  estimateRunwayHours,
} = require('./billing.pricing');
const { convertServerBillingMode } = require('./billing.lifecycle');
const { activePlanFilter } = require('./billing.renewal');
const { getCachedPowerStatesMap } = require('../server/server.powerState');

async function getPublicBillingConfig() {
  const settings = await getSettings();
  return {
    ...getBillingConfig(settings),
    currency: (settings?.localization?.currency || 'USD').toUpperCase(),
  };
}

async function getBillingQuote(limits) {
  const config = await getPublicBillingConfig();
  if (config.mode !== 'hourly') {
    throw AppError.forbidden('Hourly billing quotes are only available in Pay-As-You-Go mode', 'ERR_FEATURE_DISABLED_IN_CLASSIC_MODE');
  }
  const [loc, egg] = await Promise.all([
    limits.locationId ? Location.findOne(buildIdFilter(limits.locationId)).select('hourlyRate').lean() : null,
    limits.eggId ? Egg.findOne(buildIdFilter(limits.eggId)).select('hourlyRate').lean() : null,
  ]);
  return {
    mode: config.mode,
    breakdown: calculateRateBreakdown(limits, config.ratesPerHour, {
      locationHourlyRate: loc?.hourlyRate || 0,
      eggHourlyRate: egg?.hourlyRate || 0,
    }),
  };
}

async function getBillingSummary(userId) {
  const [globalVer, userVer, billingVer] = await getCacheVersions([
    'api:servers:global',
    `api:servers:${userId}`,
    `user:billing:${userId}`,
  ]);
  const cacheKey = `billing:summary:${userId}:v${globalVer}:${userVer}:${billingVer}`;
  return getOrSetCache(cacheKey, async () => {
    const user = await User.findOne(buildIdFilter(userId)).select('_id publicId coins').lean();
    if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

    const [config, servers] = await Promise.all([
      getPublicBillingConfig(),
      Server.find({ owner: user._id })
        .select('publicId name status suspended identifier billing limits')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const powerMap = await getCachedPowerStatesMap(
      servers.map((s) => ({
        publicId: s.publicId,
        identifier: s.identifier,
        status: s.status,
        suspended: Boolean(s.status === 'suspended' || s.suspended),
        unreachable: false,
      }))
    );

    let totalHourlyRate = 0;
    let activeRunningHourlyRate = 0;
    let hourlyServerCount = 0;
    let runningServerCount = 0;

    const serverBreakdown = servers.map((s) => {
      const isHourly = isServerHourlyMode(s);
      const rate = isHourly ? roundCoins(s.billing?.hourlyRate || 0) : 0;
      const powerState = powerMap.get(s.publicId) || null;
      const isRunning = powerState === 'running' || powerState === 'starting' || powerState === 'restarting';
      if (isRunning) runningServerCount += 1;
      if (isHourly) {
        hourlyServerCount += 1;
        if (s.status !== 'suspended') {
          totalHourlyRate = roundCoins(totalHourlyRate + rate);
          if (isRunning) activeRunningHourlyRate = roundCoins(activeRunningHourlyRate + rate);
        }
      }
      return {
        id: s.publicId,
        name: s.name,
        mode: isHourly ? 'hourly' : 'classic',
        status: s.status,
        powerState,
        hourlyRate: rate,
        prepaidRunningSeconds: isHourly ? Number(s.billing?.prepaidRunningSeconds || 0) : 0,
        accruedRunningSeconds: isHourly ? Number(s.billing?.accruedRunningSeconds || 0) : 0,
        totalCoinsCharged: roundCoins(s.billing?.totalCoinsCharged || 0),
        lastBilledAt: isHourly ? (s.billing?.lastBilledAt || null) : null,
      };
    });

    const coins = roundCoins(user.coins || 0);
    const summary = {
      mode: config.mode,
      currency: config.currency,
      coins,
      totalHourlyRate,
      activeRunningHourlyRate,
      estimatedRunwayHours: estimateRunwayHours(coins, activeRunningHourlyRate > 0 ? activeRunningHourlyRate : totalHourlyRate),
      hourlyServerCount,
      runningServerCount,
      servers: serverBreakdown,
    };
    if (config.mode === 'hourly') {
      summary.ratesPerHour = config.ratesPerHour;
      summary.limits = config.limits;
      summary.topUp = config.topUp;
    } else {
      summary.plans = config.plans;
      summary.renewal = config.renewal;
    }
    return summary;
  }, 8);
}

async function getCoinTransactions(userId, { page = 1, pageSize = 20 }) {
  const user = await User.findOne(buildIdFilter(userId)).select('_id').lean();
  if (!user) return { data: [], meta: { total: 0, page, pageSize } };

  const skip = (page - 1) * pageSize;
  const [rows, total] = await Promise.all([
    CoinTransaction.find({ userId: user._id })
      .populate('serverId', 'name publicId')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(pageSize)
      .lean(),
    CoinTransaction.countDocuments({ userId: user._id }),
  ]);

  const data = rows.map((row) => ({
    id: row.publicId,
    type: row.type,
    amount: roundCoins(row.amount),
    balanceAfter: roundCoins(row.balanceAfter),
    description: row.description || '',
    server: row.serverId ? { id: row.serverId.publicId, name: row.serverId.name } : null,
    createdAt: row.createdAt,
  }));

  return { data, meta: { total, page, pageSize } };
}

async function getAdminBillingOverview() {
  const settings = await getSettings();
  const config = getBillingConfig(settings);
  const now = new Date();
  const [hourlyServers, totalServers, activeSubscriptions, coinAgg, chargedAgg] = await Promise.all([
    Server.countDocuments({ 'billing.mode': 'hourly', status: { $ne: 'deleting' } }),
    Server.countDocuments({ status: { $ne: 'deleting' } }),
    UserPlan.countDocuments(activePlanFilter(now)),
    User.aggregate([{ $group: { _id: null, total: { $sum: { $ifNull: ['$coins', 0] } } } }]),
    Server.aggregate([{ $group: { _id: null, total: { $sum: { $ifNull: ['$billing.totalCoinsCharged', 0] } } } }]),
  ]);
  return {
    mode: config.mode,
    currency: (settings?.localization?.currency || 'USD').toUpperCase(),
    hourlyServers,
    classicServers: Math.max(0, totalServers - hourlyServers),
    activeSubscriptions,
    totalCreditsCirculating: roundCoins(coinAgg[0]?.total || 0),
    totalCoinsCharged: roundCoins(chargedAgg[0]?.total || 0),
    billing: config,
  };
}

async function adminConvertServerMode(serverId, mode) {
  const server = await Server.findOne(buildIdFilter(serverId))
    .populate('owner', 'publicId')
    .populate('locationId', 'hourlyRate')
    .populate('eggId', 'hourlyRate');
  if (!server) throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
  const config = await getPublicBillingConfig();
  const result = await convertServerBillingMode(server, mode, config.ratesPerHour, {
    locationHourlyRate: server.locationId?.hourlyRate || 0,
    eggHourlyRate: server.eggId?.hourlyRate || 0,
  });
  await invalidateServerCaches({
    userId: server.owner?.publicId || null,
    publicServerId: server.publicId,
  });
  return { ok: true, serverId: server.publicId, ...result };
}

module.exports = {
  getPublicBillingConfig,
  getBillingQuote,
  getBillingSummary,
  getCoinTransactions,
  getAdminBillingOverview,
  adminConvertServerMode,
};
