const Location = require('../../models/Location');
const Plan = require('../../models/Plan');
const UserPlan = require('../../models/UserPlan');
const User = require('../../models/User');
const { getCache, getCacheMany, setCache } = require('../../lib/redis');
const { getSettings } = require('../../lib/settings');
const { isHourlyMode } = require('../billing/billing.pricing');
const { activePlanFilter } = require('../billing/billing.renewal');
const AppError = require('../../utils/AppError');

const { formatPublicEntity, isValidPublicId, buildIdFilter } = require('../../utils/publicId');

let locationsInFlightPromise = null;

function applyLocationModeFields(locations, hourly, tokens = null) {
  return locations.map((l) => {
    const out = { ...l };
    if (hourly) {
      delete out.allowedPlans;
      delete out.allowedPlanNames;
      if (tokens) out.isPlanAllowed = true;
    } else {
      delete out.hourlyRate;
      if (tokens) {
        out.isPlanAllowed = !Array.isArray(l.allowedPlans) || l.allowedPlans.length === 0 || l.allowedPlans.some((ap) => tokens.has(String(ap)));
      }
    }
    return out;
  });
}

class LocationService {
  async getPublicLocations(userId) {
    try {
      const settings = await getSettings();
      const hourly = isHourlyMode(settings);
      let locationsWithData = await getCache('api:locations');

      if (!locationsWithData) {
        if (locationsInFlightPromise) {
          locationsWithData = await locationsInFlightPromise;
        } else {
          locationsInFlightPromise = (async () => {
            try {
              const allPlans = await Plan.find({}, 'publicId name').lean();
              const planNameMap = new Map(allPlans.map((p) => [p.publicId, p.name]));

              const aggregatedLocations = await Location.aggregate([
                {
                  $lookup: {
                    from: 'servers',
                    localField: '_id',
                    foreignField: 'locationId',
                    as: 'servers',
                  },
                },
                {
                  $addFields: {
                    serverCount: { $size: '$servers' },
                  },
                },
                {
                  $project: {
                    servers: 0,
                    platform: 0,
                    __v: 0,
                  },
                },
              ]);

              const pingKeys = aggregatedLocations.map((loc) => `ping:${loc.publicId}`);
              const pingsData = await getCacheMany(pingKeys);

              const computed = aggregatedLocations.map((location, idx) => {
                const cacheData = pingsData[idx];
                const ping = cacheData ? cacheData.ping : null;

                const allowedPlanNames = (location.allowedPlans || [])
                  .map((ap) => planNameMap.get(ap))
                  .filter(Boolean);
                const allowedPlanIds = (location.allowedPlans || [])
                  .filter((ap) => isValidPublicId(ap, 'plan'));

                const cleanLocation = formatPublicEntity(location, 'location');

                return {
                  ...cleanLocation,
                  id: cleanLocation.id,
                  hourlyRate: Number(location.hourlyRate || 0),
                  ping,
                  allowedPlans: allowedPlanIds,
                  allowedPlanNames: [...new Set(allowedPlanNames)],
                };
              });

              await setCache('api:locations', computed, 60);
              return computed;
            } finally {
              locationsInFlightPromise = null;
            }
          })();

          locationsWithData = await locationsInFlightPromise;
        }
      }

      if (!userId || hourly) {
        return applyLocationModeFields(locationsWithData, hourly, userId && hourly ? new Set() : null);
      }

      try {
        const user = await User.findOne(buildIdFilter(userId)).select('_id').lean();
        const active = user
          ? await UserPlan.find({ userId: user._id, ...activePlanFilter() }).select('planId').populate('planId', 'name publicId').lean()
          : [];
        const tokens = new Set([
          ...active.map((p) => p?.planId?.name).filter(Boolean),
          ...active.map((p) => p?.planId?.publicId).filter(Boolean),
        ]);
        return applyLocationModeFields(locationsWithData, hourly, tokens);
      } catch (userPlanError) {
        process.stderr.write(`[LocationService] Failed to evaluate user plan access: ${userPlanError?.message || userPlanError}\n`);
        return applyLocationModeFields(locationsWithData, hourly);
      }
    } catch (error) {
      throw error instanceof AppError ? error : new AppError('Failed to fetch locations', 500, 'ERR_LOCATIONS_FETCH_FAILED');
    }
  }
}

module.exports = new LocationService();
