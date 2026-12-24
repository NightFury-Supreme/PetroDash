const ShopItem = require('../../../models/ShopItem');
const { ensureShopPresets } = require('../../../lib/shopPresets');
const { getOrSetCache, deleteCache, acquireLock, releaseLock } = require('../../../lib/redis');
const { writeAudit } = require('../../../middleware/audit');
const AppError = require('../../../utils/AppError');
const { pickAllowedFields, computeFieldDiffs, toSafeString } = require('../../../utils/safeFields');

const SHOP_ITEM_KEYS = ['diskMb', 'memoryMb', 'cpuPercent', 'backups', 'databases', 'allocations', 'serverSlots'];
const SHOP_UPDATE_FIELDS = ['amountPerUnit', 'pricePerUnit', 'description', 'enabled', 'maxPerPurchase'];

const listShopItems = async () => {
  return getOrSetCache('admin:shop', async () => {
    await ensureShopPresets();
    const items = await ShopItem.find({}).lean().sort({ key: 1 });
    return items.map((item) => {
      const { _id: _dbId, __v: _version, ...itemData } = item;
      return {
        ...itemData,
        id: item.key,
      };
    });
  }, 30);
};

const createShopItem = async () => {
  throw AppError.badRequest('Presets only. Creation disabled.', 'ERR_SHOP_CREATION_DISABLED');
};

const updateShopItem = async (id, data, req) => {
  if (!req.user || !req.user.sub) {
    throw AppError.unauthorized('User not properly authenticated', 'ERR_UNAUTHORIZED');
  }

  const safeKey = SHOP_ITEM_KEYS.find((k) => k === toSafeString(id).trim());
  if (!safeKey) {
    throw AppError.notFound('Shop item not found', 'ERR_SHOP_NOT_FOUND');
  }

  const safeData = pickAllowedFields(data, SHOP_UPDATE_FIELDS);
  if (Object.keys(safeData).length === 0) {
    throw AppError.badRequest('No valid fields to update', 'ERR_NO_FIELDS_TO_UPDATE');
  }

  const lockKey = `admin:shop:lock:${safeKey}`;
  const lockToken = await acquireLock(lockKey, 3000);
  if (!lockToken) {
    throw AppError.conflict('ERR_OPERATION_IN_PROGRESS');
  }

  try {
    const existingItem = await ShopItem.findOne({ key: { $eq: safeKey } });
    if (!existingItem) {
      throw AppError.notFound('Shop item not found', 'ERR_SHOP_NOT_FOUND');
    }

    const updatedItem = await ShopItem.findByIdAndUpdate(
      existingItem._id,
      { $set: safeData },
      { returnDocument: 'after', runValidators: true }
    );

    await Promise.allSettled([
      deleteCache('admin:shop'),
      deleteCache('api:shop'),
    ]);

    const originalItem = existingItem.toObject();
    const newItem = updatedItem.toObject();
    const changes = computeFieldDiffs(safeData, originalItem, newItem, SHOP_UPDATE_FIELDS);

    await writeAudit(req, 'admin.shop.update', 'shop_item', existingItem.key, {
      changes: Object.keys(changes).length > 0 ? changes : undefined,
    });

    const { _id: _dbId, __v: _version, ...itemData } = newItem;
    return {
      ...itemData,
      id: updatedItem.key,
    };
  } finally {
    await releaseLock(lockKey, lockToken);
  }
};

const deleteShopItem = async () => {
  throw AppError.badRequest('Presets only. Deletion disabled.', 'ERR_SHOP_DELETION_DISABLED');
};

module.exports = {
  listShopItems,
  createShopItem,
  updateShopItem,
  deleteShopItem,
};
