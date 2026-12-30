const Egg = require('../../../models/Egg');
const EggCategory = require('../../../models/EggCategory');
const Server = require('../../../models/Server');
const AppError = require('../../../utils/AppError');
const { acquireLock, releaseLock } = require('../../../lib/redis');
const { withEntityLock } = require('../../../lib/entityLock');
const { buildIdFilter, formatPublicEntity } = require('../../../utils/publicId');
const { pickAllowedFields, computeFieldDiffs, toSafeString } = require('../../../utils/safeFields');
const { clearEggCaches } = require('./eggs.admin.service');
const { roundCoins } = require('../../billing/billing.pricing');
const { recalculateHourlyRatesForFilter } = require('../../billing/billing.recalc');

const EGG_FIELDS = ['name', 'category', 'icon', 'pterodactylEggId', 'pterodactylNestId', 'recommended', 'hourlyRate', 'description', 'env', 'allowedPlans'];

function sanitizeEggPayload(data) {
  const safe = pickAllowedFields(data, EGG_FIELDS);
  if (safe.name !== undefined) safe.name = toSafeString(safe.name).trim();
  if (safe.category !== undefined) safe.category = toSafeString(safe.category).trim();
  if (safe.icon !== undefined) safe.icon = toSafeString(safe.icon).trim();
  if (safe.pterodactylEggId !== undefined) safe.pterodactylEggId = Number(safe.pterodactylEggId);
  if (safe.pterodactylNestId !== undefined) safe.pterodactylNestId = Number(safe.pterodactylNestId);
  if (safe.recommended !== undefined) safe.recommended = Boolean(safe.recommended);
  if (safe.hourlyRate !== undefined) safe.hourlyRate = roundCoins(Math.max(0, Number(safe.hourlyRate) || 0));
  if (safe.description !== undefined) safe.description = toSafeString(safe.description).trim();
  if (Array.isArray(safe.env)) {
    safe.env = safe.env.map((item) => ({
      key: toSafeString(item?.key).trim(),
      value: toSafeString(item?.value),
    }));
  }
  if (Array.isArray(safe.allowedPlans)) {
    safe.allowedPlans = safe.allowedPlans.map((p) => toSafeString(p).trim()).filter(Boolean);
  }
  return safe;
}

const createEgg = async (data) => {
  const lockKey = 'lock:egg:create';
  const lockToken = await acquireLock(lockKey, 5000);
  if (!lockToken) throw AppError.conflict('Concurrent egg operation in progress', 'ERR_CONCURRENT_TRANSACTION');

  try {
    const payload = sanitizeEggPayload(data);
    if (payload.category) {
      const catDoc = await EggCategory.findOne(buildIdFilter(payload.category)).select('_id').lean();
      if (!catDoc) throw AppError.badRequest('Egg category not found', 'ERR_EGG_CATEGORY_NOT_FOUND');
      payload.category = catDoc._id;
    }
    const egg = await Egg.create(payload);
    await clearEggCaches();
    return formatPublicEntity(egg.toObject(), 'egg');
  } finally {
    await releaseLock(lockKey, lockToken);
  }
};

const updateEgg = async (id, data) => {
  return withEntityLock(Egg, id, 'lock:egg', 5000, async (canonical) => {
    const original = await Egg.findById(canonical._id).lean();
    if (!original) throw AppError.notFound('Egg not found', 'ERR_EGG_NOT_FOUND');

    const updateData = sanitizeEggPayload(data);
    if (updateData.category) {
      const catDoc = await EggCategory.findOne(buildIdFilter(updateData.category)).select('_id').lean();
      if (!catDoc) throw AppError.badRequest('Egg category not found', 'ERR_EGG_CATEGORY_NOT_FOUND');
      updateData.category = catDoc._id;
    }

    const egg = await Egg.findByIdAndUpdate(original._id, { $set: updateData }, { returnDocument: 'after' }).lean();
    try {
      if (updateData.hourlyRate !== undefined && roundCoins(original.hourlyRate || 0) !== roundCoins(egg.hourlyRate || 0)) {
        await recalculateHourlyRatesForFilter({ eggId: original._id });
      }
    } finally {
      await clearEggCaches(original.publicId);
    }

    const changes = computeFieldDiffs(updateData, original, egg, EGG_FIELDS);
    return { egg: formatPublicEntity(egg, 'egg'), changes };
  }, {
    notFoundMessage: 'Egg not found',
    notFoundCode: 'ERR_EGG_NOT_FOUND',
    errorMessage: 'Concurrent egg operation in progress',
    errorCode: 'ERR_CONCURRENT_TRANSACTION',
    statusCode: 409,
  });
};

const deleteEgg = async (id) => {
  return withEntityLock(Egg, id, 'lock:egg', 5000, async (canonical) => {
    const egg = await Egg.findById(canonical._id).lean();
    if (!egg) throw AppError.notFound('Egg not found', 'ERR_EGG_NOT_FOUND');

    const serversCount = await Server.countDocuments({ eggId: egg._id });
    if (serversCount > 0) throw AppError.badRequest('Cannot delete egg with existing servers', 'ERR_EGG_HAS_SERVERS');

    await Egg.findByIdAndDelete(egg._id);
    await clearEggCaches(egg.publicId);
    return formatPublicEntity(egg, 'egg');
  }, {
    notFoundMessage: 'Egg not found',
    notFoundCode: 'ERR_EGG_NOT_FOUND',
    errorMessage: 'Concurrent egg operation in progress',
    errorCode: 'ERR_CONCURRENT_TRANSACTION',
    statusCode: 409,
  });
};

const createEggCategory = async (name) => {
  const lockKey = 'lock:egg_category:create';
  const lockToken = await acquireLock(lockKey, 5000);
  if (!lockToken) throw AppError.conflict('Concurrent category operation in progress', 'ERR_CONCURRENT_TRANSACTION');

  try {
    const cat = await EggCategory.create({ name: name.trim() });
    await clearEggCaches();
    return { id: cat.publicId, name: cat.name, eggCount: 0, catObj: cat };
  } catch (e) {
    if (e.code === 11000) throw AppError.badRequest('Category already exists', 'ERR_EGG_CATEGORY_DUPLICATE');
    throw AppError.internal('Failed to create egg category', 'ERR_INTERNAL_SERVER');
  } finally {
    await releaseLock(lockKey, lockToken);
  }
};

const updateEggCategory = async (id, name) => {
  return withEntityLock(EggCategory, id, 'lock:egg_category', 5000, async (canonical) => {
    const cat = await EggCategory.findById(canonical._id);
    if (!cat) throw AppError.notFound('Category not found', 'ERR_EGG_CATEGORY_NOT_FOUND');

    const oldName = cat.name;
    const newName = name.trim();
    if (oldName === newName) return { cat, oldName, newName, changed: false };

    cat.name = newName;
    try {
      await cat.save();
    } catch (e) {
      if (e.code === 11000) throw AppError.conflict('Category already exists', 'ERR_EGG_CATEGORY_DUPLICATE');
      throw e;
    }

    await clearEggCaches();
    return { cat, oldName, newName, changed: true };
  }, {
    notFoundMessage: 'Category not found',
    notFoundCode: 'ERR_EGG_CATEGORY_NOT_FOUND',
    errorMessage: 'Concurrent category operation in progress',
    errorCode: 'ERR_CONCURRENT_TRANSACTION',
    statusCode: 409,
  });
};

const deleteEggCategory = async (id) => {
  return withEntityLock(EggCategory, id, 'lock:egg_category', 5000, async (canonical) => {
    const cat = await EggCategory.findById(canonical._id);
    if (!cat) throw AppError.notFound('Category not found', 'ERR_EGG_CATEGORY_NOT_FOUND');

    const count = await Egg.countDocuments({ category: cat._id });
    if (count > 0) throw AppError.badRequest('Cannot delete category with associated eggs', 'ERR_EGG_CATEGORY_HAS_EGGS');

    await cat.deleteOne();
    await clearEggCaches();
    return cat;
  }, {
    notFoundMessage: 'Category not found',
    notFoundCode: 'ERR_EGG_CATEGORY_NOT_FOUND',
    errorMessage: 'Concurrent category operation in progress',
    errorCode: 'ERR_CONCURRENT_TRANSACTION',
    statusCode: 409,
  });
};

module.exports = {
  createEgg,
  updateEgg,
  deleteEgg,
  createEggCategory,
  updateEggCategory,
  deleteEggCategory,
};

