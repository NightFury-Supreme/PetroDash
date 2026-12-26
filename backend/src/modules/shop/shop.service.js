const ShopItem = require('../../models/ShopItem');
const User = require('../../models/User');
const { calculateUserTotalResources } = require('../../utils/resourceCalculator');
const { getOrSetCache, acquireLock, releaseLock } = require('../../lib/redis');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const { buildIdFilter } = require('../../utils/publicId');
const { getSettings } = require('../../lib/settings');
const { isHourlyMode, roundCoins } = require('../billing/billing.pricing');
const { debitUserCoinsAtomic, creditUserCoinsAtomic } = require('../billing/billing.wallet');
const AppError = require('../../utils/AppError');

const ALLOWED_ITEM_KEYS = [
  'diskMb',
  'memoryMb',
  'cpuPercent',
  'backups',
  'databases',
  'allocations',
  'serverSlots'
];

class ShopService {
  async getActiveItems() {
    const settings = await getSettings();
    if (isHourlyMode(settings)) return [];
    return getOrSetCache('api:shop', async () => {
      const items = await ShopItem.find({ enabled: true }).lean();
      return items.map((item) => {
        const { _id: _dbId, __v: _version, ...itemData } = item;
        return {
          ...itemData,
          id: item.key,
        };
      });
    }, 60);
  }

  async purchaseItem(userId, itemKey, quantity) {
    const settings = await getSettings();
    if (isHourlyMode(settings)) {
      throw AppError.forbidden('Resource shop items are disabled in Pay-As-You-Go mode', 'ERR_FEATURE_DISABLED_IN_HOURLY_MODE');
    }
    const lockKey = `user:${userId}:purchase`;
    const lockToken = await acquireLock(lockKey, 10000);
    if (!lockToken) {
      throw AppError.conflict('Operation in progress, please wait', 'ERR_CONCURRENT_TRANSACTION');
    }

    try {
      const safeItemKey = ALLOWED_ITEM_KEYS.find((k) => k === itemKey);
      if (!safeItemKey) {
        throw AppError.badRequest('Invalid item key', 'ERR_SHOP_INVALID_ITEM');
      }

      const item = await ShopItem.findOne({ key: { $eq: safeItemKey }, enabled: true }).lean();
      if (!item) {
        throw AppError.notFound('Item not found', 'ERR_SHOP_ITEM_NOT_FOUND');
      }

      if (Number(item.maxPerPurchase || 0) > 0 && quantity > Number(item.maxPerPurchase)) {
        throw AppError.badRequest(`Max ${item.maxPerPurchase} per purchase`, 'ERR_SHOP_MAX_PER_PURCHASE', { max: item.maxPerPurchase });
      }

      const rawTotal = Number(item.pricePerUnit) * quantity;
      const rawIncrement = Number(item.amountPerUnit) * quantity;
      if (!Number.isFinite(rawTotal) || rawTotal < 0 || !Number.isFinite(rawIncrement) || rawIncrement <= 0) {
        throw AppError.badRequest('Invalid shop item pricing configuration', 'ERR_SHOP_INVALID_ITEM');
      }
      const totalPrice = roundCoins(rawTotal);
      const increment = rawIncrement;
      const keyToField = item.key;

      const user = await User.findOne(buildIdFilter(userId)).select('_id publicId coins resources').lean();
      if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

      const debit = await debitUserCoinsAtomic({
        userId: user._id,
        amount: totalPrice,
        type: 'shop_purchase',
        description: `Purchased ${quantity}x ${item.name || safeItemKey}`,
        meta: { itemKey: safeItemKey, quantity, increment, unitPrice: Number(item.pricePerUnit) },
      });

      if (!debit.ok) {
        throw AppError.badRequest('Insufficient coins', 'ERR_SHOP_INSUFFICIENT_COINS');
      }

      let updatedUser;
      try {
        updatedUser = await User.findOneAndUpdate(
          { _id: user._id },
          { $inc: { [`resources.${safeItemKey}`]: increment } },
          { returnDocument: 'after' }
        );
        if (!updatedUser) {
          throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
        }
      } catch (incErr) {
        if (debit.charged > 0) {
          await creditUserCoinsAtomic({
            userId: user._id,
            amount: debit.charged,
            type: 'refund',
            description: `Refund: failed shop purchase (${safeItemKey})`,
            meta: { itemKey: safeItemKey, quantity },
          }).catch((refundErr) => {
            process.stderr.write(`[ShopService] Failed to refund shop purchase for ${user.publicId}: ${refundErr?.message || refundErr}\n`);
          });
        }
        throw incErr;
      }

      await invalidateUserCaches(user.publicId);

      const { totalResources } = await calculateUserTotalResources(updatedUser);

      const changes = Object.fromEntries([
        [
          'coins',
          {
            old: roundCoins(debit.balanceAfter + debit.charged),
            new: debit.balanceAfter
          }
        ],
        [
          safeItemKey,
          {
            old: (updatedUser.resources[keyToField] || 0) - increment,
            new: updatedUser.resources[keyToField] || 0
          }
        ]
      ]);

      return {
        updatedUser,
        totalResources,
        item,
        totalPrice: debit.charged,
        increment,
        changes
      };
    } finally {
      await releaseLock(lockKey, lockToken);
    }
  }
}

module.exports = new ShopService();
