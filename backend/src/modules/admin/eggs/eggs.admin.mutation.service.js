const Egg = require('../../../models/Egg');
const EggCategory = require('../../../models/EggCategory');
const Server = require('../../../models/Server');
const AppError = require('../../../utils/AppError');
const { acquireLock, releaseLock } = require('../../../lib/redis');
const { buildIdFilter, formatPublicEntity } = require('../../../utils/publicId');
const { pickAllowedFields, computeFieldDiffs, toSafeString } = require('../../../utils/safeFields');
const { clearEggCaches } = require('./eggs.admin.service');

const EGG_FIELDS = ['name', 'category', 'icon', 'pterodactylEggId', 'pterodactylNestId', 'recommended', 'description', 'env', 'allowedPlans'];

function sanitizeEggPayload(data) {
  const safe = pickAllowedFields(data, EGG_FIELDS);
  if (safe.name !== undefined) safe.name = toSafeString(safe.name).trim();
  if (safe.category !== undefined) safe.category = toSafeString(safe.category).trim();
  if (safe.icon !== undefined) safe.icon = toSafeString(safe.icon).trim();
  if (safe.pterodactylEggId !== undefined) safe.pterodactylEggId = Number(safe.pterodactylEggId);
  if (safe.pterodactylNestId !== undefined) safe.pterodactylNestId = Number(safe.pterodactylNestId);
  if (safe.recommended !== undefined) safe.recommended = Boolean(safe.recommended);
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
  const lockKey = `lock:egg:${id}`;
  const lockToken = await acquireLock(lockKey, 5000);
  if (!lockToken) throw AppError.conflict('Concurrent egg operation in progress', 'ERR_CONCURRENT_TRANSACTION');

  try {
    const original = await Egg.findOne(buildIdFilter(id)).lean();
    if (!original) throw AppError.notFound('Egg not found', 'ERR_EGG_NOT_FOUND');

    const updateData = sanitizeEggPayload(data);
    if (updateData.category) {
      const catDoc = await EggCategory.findOne(buildIdFilter(updateData.category)).select('_id').lean();
      if (!catDoc) throw AppError.badRequest('Egg category not found', 'ERR_EGG_CATEGORY_NOT_FOUND');
      updateData.category = catDoc._id;
    }

    const egg = await Egg.findByIdAndUpdate(original._id, { $set: updateData }, { returnDocument: 'after' }).lean();
    await clearEggCaches(original.publicId);

    const changes = computeFieldDiffs(updateData, original, egg, EGG_FIELDS);
    return { egg: formatPublicEntity(egg, 'egg'), changes };
  } finally {
    await releaseLock(lockKey, lockToken);
  }
};

const deleteEgg = async (id) => {
  const lockKey = `lock:egg:${id}`;
  const lockToken = await acquireLock(lockKey, 5000);
  if (!lockToken) throw AppError.conflict('Concurrent egg operation in progress', 'ERR_CONCURRENT_TRANSACTION');

  try {
    const egg = await Egg.findOne(buildIdFilter(id)).lean();
    if (!egg) throw AppError.notFound('Egg not found', 'ERR_EGG_NOT_FOUND');

    const serversCount = await Server.countDocuments({ eggId: egg._id });
    if (serversCount > 0) throw AppError.badRequest('Cannot delete egg with existing servers', 'ERR_EGG_HAS_SERVERS');

    await Egg.findByIdAndDelete(egg._id);
    await clearEggCaches(egg.publicId);
    return formatPublicEntity(egg, 'egg');
  } finally {
    await releaseLock(lockKey, lockToken);
  }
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
  const lockKey = `lock:egg_category:${id}`;
  const lockToken = await acquireLock(lockKey, 5000);
  if (!lockToken) throw AppError.conflict('Concurrent category operation in progress', 'ERR_CONCURRENT_TRANSACTION');

  try {
    const cat = await EggCategory.findOne(buildIdFilter(id));
    if (!cat) throw AppError.notFound('Category not found', 'ERR_EGG_CATEGORY_NOT_FOUND');

    const oldName = cat.name;
    const newName = name.trim();
    if (oldName === newName) return { cat, oldName, newName, changed: false };

    cat.name = newName;
    await cat.save();

    await clearEggCaches();
    return { cat, oldName, newName, changed: true };
  } finally {
    await releaseLock(lockKey, lockToken);
  }
};

const deleteEggCategory = async (id) => {
  const lockKey = `lock:egg_category:${id}`;
  const lockToken = await acquireLock(lockKey, 5000);
  if (!lockToken) throw AppError.conflict('Concurrent category operation in progress', 'ERR_CONCURRENT_TRANSACTION');

  try {
    const cat = await EggCategory.findOne(buildIdFilter(id));
    if (!cat) throw AppError.notFound('Category not found', 'ERR_EGG_CATEGORY_NOT_FOUND');

    const count = await Egg.countDocuments({ category: cat._id });
    if (count > 0) throw AppError.badRequest('Cannot delete category with associated eggs', 'ERR_EGG_CATEGORY_HAS_EGGS');

    await cat.deleteOne();
    await clearEggCaches();
    return cat;
  } finally {
    await releaseLock(lockKey, lockToken);
  }
};

module.exports = {
  createEgg,
  updateEgg,
  deleteEgg,
  createEggCategory,
  updateEggCategory,
  deleteEggCategory,
};

