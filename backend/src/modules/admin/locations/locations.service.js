const Location = require('../../../models/Location');
const Plan = require('../../../models/Plan');
const Server = require('../../../models/Server');
const AppError = require('../../../utils/AppError');
const { deleteCache, getOrSetCache, acquireLock, releaseLock } = require('../../../lib/redis');
const { withEntityLock } = require('../../../lib/entityLock');
const { buildIdFilter, formatPublicEntity, isValidPublicId } = require('../../../utils/publicId');
const { pickAllowedFields, computeFieldDiffs, toSafeString } = require('../../../utils/safeFields');
const { runPingSweep } = require('../../../services/pingWorker');
const { roundCoins } = require('../../billing/billing.pricing');
const { recalculateHourlyRatesForFilter } = require('../../billing/billing.recalc');

const ADMIN_LOCATIONS_CACHE_KEY = 'admin:locations';
const API_LOCATIONS_CACHE_KEY = 'api:locations';
const CACHE_TTL_SECONDS = 30;
const LOCATION_FIELDS = ['name', 'flag', 'latencyUrl', 'serverLimit', 'hourlyRate', 'platform', 'allowedPlans'];
const PLATFORM_FIELDS = ['platformLocationId', 'swapMb', 'blockIoWeight', 'cpuPinning'];

function sanitizeLocationPayload(data) {
  const safe = pickAllowedFields(data, LOCATION_FIELDS);
  if (safe.name !== undefined) safe.name = toSafeString(safe.name).trim();
  if (safe.flag !== undefined) safe.flag = toSafeString(safe.flag).trim();
  if (safe.latencyUrl !== undefined) safe.latencyUrl = toSafeString(safe.latencyUrl).trim();
  if (safe.serverLimit !== undefined) safe.serverLimit = Number(safe.serverLimit);
  if (safe.hourlyRate !== undefined) safe.hourlyRate = roundCoins(Math.max(0, Number(safe.hourlyRate) || 0));
  if (safe.platform && typeof safe.platform === 'object') {
    const p = pickAllowedFields(safe.platform, PLATFORM_FIELDS);
    if (p.platformLocationId !== undefined) p.platformLocationId = toSafeString(p.platformLocationId).trim();
    if (p.swapMb !== undefined) p.swapMb = Number(p.swapMb);
    if (p.blockIoWeight !== undefined) p.blockIoWeight = Number(p.blockIoWeight);
    if (p.cpuPinning !== undefined) p.cpuPinning = toSafeString(p.cpuPinning).trim();
    safe.platform = p;
  }
  if (Array.isArray(safe.allowedPlans)) {
    safe.allowedPlans = safe.allowedPlans.map((ap) => toSafeString(ap).trim()).filter(Boolean);
  }
  return safe;
}

async function clearLocationCaches(publicId = null) {
  const ops = [
    deleteCache(ADMIN_LOCATIONS_CACHE_KEY),
    deleteCache(API_LOCATIONS_CACHE_KEY),
  ];
  if (publicId) ops.push(deleteCache(`admin:location:${publicId}`));
  await Promise.all(ops);
}

async function getLocations() {
  return getOrSetCache(ADMIN_LOCATIONS_CACHE_KEY, async () => {
    const allPlans = await Plan.find({}, 'publicId name').lean();
    const planNameMap = new Map(allPlans.map((p) => [p.publicId, p.name]));

    const mappedItems = await Location.aggregate([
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
          serversCount: { $size: '$servers' },
        },
      },
      {
        $project: {
          servers: 0,
        },
      },
      {
        $sort: { createdAt: -1 },
      },
    ]);

    return mappedItems.map((loc) => {
      const allowedPlanNames = (loc.allowedPlans || [])
        .map((ap) => planNameMap.get(ap))
        .filter(Boolean);
      const allowedPlanIds = (loc.allowedPlans || [])
        .filter((ap) => isValidPublicId(ap, 'plan'));
      return formatPublicEntity({
        ...loc,
        allowedPlans: allowedPlanIds,
        allowedPlanNames: [...new Set(allowedPlanNames)],
      }, 'location');
    });
  }, CACHE_TTL_SECONDS);
}

async function createLocation(data) {
  const lockKey = 'lock:location:create';
  const lockToken = await acquireLock(lockKey, 5000);
  if (!lockToken) throw AppError.conflict('Concurrent location operation in progress', 'ERR_CONCURRENT_TRANSACTION');

  try {
    const safeData = sanitizeLocationPayload(data);
    const created = await Location.create(safeData);
    await clearLocationCaches();
    setImmediate(() => {
      runPingSweep().catch((err) => {
        process.stderr.write(`[locations.service] runPingSweep failed: ${err?.message || err}\n`);
      });
    });
    return formatPublicEntity(created.toObject(), 'location');
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

async function getLocationById(id) {
  return getOrSetCache(`admin:location:${id}`, async () => {
    const loc = await Location.findOne(buildIdFilter(id)).lean();
    if (!loc) {
      throw AppError.notFound('Location not found', 'ERR_LOCATION_NOT_FOUND');
    }
    const serversCount = await Server.countDocuments({ locationId: loc._id });
    return formatPublicEntity({ ...loc, serversCount }, 'location');
  }, CACHE_TTL_SECONDS);
}

async function updateLocation(id, data) {
  return withEntityLock(Location, id, 'lock:location', 5000, async (canonical) => {
    const original = await Location.findById(canonical._id).lean();
    if (!original) {
      throw AppError.notFound('Location not found', 'ERR_LOCATION_NOT_FOUND');
    }

    const safeData = sanitizeLocationPayload(data);
    const updated = await Location.findByIdAndUpdate(original._id, { $set: safeData }, { returnDocument: 'after', runValidators: true }).lean();
    if (safeData.hourlyRate !== undefined && roundCoins(original.hourlyRate || 0) !== roundCoins(updated.hourlyRate || 0)) {
      await recalculateHourlyRatesForFilter({ locationId: original._id });
    }
    await clearLocationCaches(original.publicId);
    setImmediate(() => {
      runPingSweep().catch((err) => {
        process.stderr.write(`[locations.service] runPingSweep failed: ${err?.message || err}\n`);
      });
    });

    const changes = computeFieldDiffs(safeData, original, updated, LOCATION_FIELDS);

    return { updated: formatPublicEntity(updated, 'location'), changes };
  }, {
    notFoundMessage: 'Location not found',
    notFoundCode: 'ERR_LOCATION_NOT_FOUND',
    errorMessage: 'Concurrent location operation in progress',
    errorCode: 'ERR_CONCURRENT_TRANSACTION',
    statusCode: 409,
  });
}

async function deleteLocation(id) {
  return withEntityLock(Location, id, 'lock:location', 5000, async (canonical) => {
    const loc = await Location.findById(canonical._id).lean();
    if (!loc) {
      throw AppError.notFound('Location not found', 'ERR_LOCATION_NOT_FOUND');
    }
    const serversCount = await Server.countDocuments({ locationId: loc._id });
    if (serversCount > 0) {
      throw AppError.badRequest('Cannot delete location with existing servers', 'ERR_LOCATION_HAS_SERVERS');
    }

    const deleted = await Location.findByIdAndDelete(loc._id).lean();
    await clearLocationCaches(loc.publicId);
    return formatPublicEntity(deleted, 'location');
  }, {
    notFoundMessage: 'Location not found',
    notFoundCode: 'ERR_LOCATION_NOT_FOUND',
    errorMessage: 'Concurrent location operation in progress',
    errorCode: 'ERR_CONCURRENT_TRANSACTION',
    statusCode: 409,
  });
}

module.exports = {
  getLocations,
  createLocation,
  getLocationById,
  updateLocation,
  deleteLocation,
  clearLocationCaches,
};
