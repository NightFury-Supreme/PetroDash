const mongoose = require('mongoose');
const Gift = require('../../../models/Gift');
const GiftRedemption = require('../../../models/GiftRedemption');
const User = require('../../../models/User');
const Plan = require('../../../models/Plan');
const AppError = require('../../../utils/AppError');
const { deleteCache, deleteCachePattern, acquireLock, releaseLock } = require('../../../lib/redis');
const { withEntityLock } = require('../../../lib/entityLock');
const { buildIdFilter, formatPublicEntity } = require('../../../utils/publicId');
const { pickAllowedFields, computeFieldDiffs } = require('../../../utils/safeFields');
const { getSettings } = require('../../../lib/settings');
const { isHourlyMode, roundCoins } = require('../../billing/billing.pricing');

const GIFT_RESOURCE_KEYS = ['diskMb', 'memoryMb', 'cpuPercent', 'backups', 'databases', 'allocations', 'serverSlots'];

function hasNonEmptyGiftResources(resources) {
  if (!resources || typeof resources !== 'object') return false;
  return GIFT_RESOURCE_KEYS.some((k) => Number(resources[k] || 0) > 0);
}

function hasNonEmptyGiftPlans(planIds) {
  return Array.isArray(planIds) && planIds.length > 0;
}

function assertValidGiftDates(validFromDate, validUntilDate) {
  if (validFromDate && validUntilDate && validFromDate.getTime() > validUntilDate.getTime()) {
    throw AppError.badRequest('validFrom must be earlier than or equal to validUntil', 'ERR_INVALID_DATE_RANGE');
  }
}

const invalidateGiftCaches = async (publicId = null) => {
  const ops = [
    deleteCache('admin:gifts:list::all:1:10:newest'),
    deleteCache('admin:gifts:list::all:1:20:newest'),
    deleteCache('admin:gifts:list::all:1:50:newest'),
    deleteCache('admin:gifts:list::active:1:10:newest'),
    deleteCache('admin:gifts:list::inactive:1:10:newest'),
    deleteCachePattern('admin:gifts:list:*'),
  ];
  if (publicId) {
    ops.push(deleteCache(`admin:gifts:detail:${publicId}`));
    ops.push(deleteCachePattern(`admin:gifts:redemptions:${publicId}:*`));
  }
  await Promise.allSettled(ops);
};

const parseDate = (d) => {
  if (!d) return null;
  const parsed = new Date(d);
  return isNaN(parsed.getTime()) ? null : parsed;
};

class GiftsMutationService {
  async createGift(data, userId) {
    const { code, description, rewards = {}, maxRedemptions, validFrom, validUntil, enabled } = data;

    if (!code || !code.trim()) {
      throw new AppError('Code is required', 400, 'ERR_GIFT_CODE_REQUIRED');
    }

    const normalizedCode = code.trim().toUpperCase();
    const lockKey = `admin:gift:create:${normalizedCode}`;
    const lockToken = await acquireLock(lockKey, 5000);
    if (!lockToken) {
      throw AppError.conflict('Operation in progress, please wait', 'ERR_CONCURRENT_TRANSACTION');
    }

    try {
      const exists = await Gift.findOne({ code: normalizedCode }).select('_id').lean();
      if (exists) {
        throw new AppError('Code already exists', 409, 'ERR_GIFT_CODE_EXISTS');
      }

      let resolvedCreatorId = undefined;
      if (userId) {
        const userDoc = await User.findOne(buildIdFilter(userId)).select('_id').lean();
        if (userDoc) resolvedCreatorId = userDoc._id;
      }

      const hourlyOnly = isHourlyMode(await getSettings());
      if (hourlyOnly && (hasNonEmptyGiftResources(rewards.resources) || hasNonEmptyGiftPlans(rewards.planIds))) {
        throw AppError.forbidden('Resource and plan gifts are disabled in hourly mode', 'ERR_FEATURE_DISABLED_IN_HOURLY_MODE');
      }

      const parsedValidFrom = parseDate(validFrom);
      const parsedValidUntil = parseDate(validUntil);
      assertValidGiftDates(parsedValidFrom, parsedValidUntil);

      let resolvedPlanIds = [];
      if (Array.isArray(rewards.planIds) && rewards.planIds.length > 0) {
        const plans = await Plan.find(buildIdFilter(rewards.planIds)).select('_id').lean();
        if (plans.length !== new Set(rewards.planIds).size) {
          throw AppError.badRequest('One or more plan IDs are invalid', 'ERR_INVALID_PLAN_ID');
        }
        resolvedPlanIds = plans.map((p) => p._id);
      }

      const emptyRes = { diskMb: 0, memoryMb: 0, cpuPercent: 0, backups: 0, databases: 0, allocations: 0, serverSlots: 0 };
      const gift = new Gift({
        code: normalizedCode,
        description: description || '',
        rewards: {
          coins: Math.min(1_000_000, Math.max(0, roundCoins(Number(rewards.coins || 0)))),
          resources: hourlyOnly ? emptyRes : {
            diskMb: Math.min(1_000_000_000, Math.max(0, parseInt(rewards.resources?.diskMb || 0, 10))),
            memoryMb: Math.min(1_000_000_000, Math.max(0, parseInt(rewards.resources?.memoryMb || 0, 10))),
            cpuPercent: Math.min(1000, Math.max(0, parseInt(rewards.resources?.cpuPercent || 0, 10))),
            backups: Math.min(10_000, Math.max(0, parseInt(rewards.resources?.backups || 0, 10))),
            databases: Math.min(10_000, Math.max(0, parseInt(rewards.resources?.databases || 0, 10))),
            allocations: Math.min(10_000, Math.max(0, parseInt(rewards.resources?.allocations || 0, 10))),
            serverSlots: Math.min(10_000, Math.max(0, parseInt(rewards.resources?.serverSlots || 0, 10))),
          },
          planIds: resolvedPlanIds,
        },
        maxRedemptions: maxRedemptions ? Math.max(0, Math.min(1_000_000, parseInt(maxRedemptions, 10))) : 0,
        validFrom: parsedValidFrom || undefined,
        validUntil: parsedValidUntil || undefined,
        enabled: enabled !== undefined ? !!enabled : true,
        createdBy: resolvedCreatorId,
        source: 'admin',
      });

      await gift.save();
      await invalidateGiftCaches(gift.publicId);
      return formatPublicEntity(gift.toObject ? gift.toObject() : gift, 'gift');
    } finally {
      await releaseLock(lockKey, lockToken);
    }
  }

  async updateGift(id, data) {
    return withEntityLock(Gift, id, 'admin:gift:mutation', 5000, async (canonical) => {
      const gift = await Gift.findById(canonical._id);
      if (!gift) {
        throw new AppError('Gift not found', 404, 'ERR_GIFT_NOT_FOUND');
      }

      const originalGift = gift.toObject();

      const { code, description, rewards, maxRedemptions, validFrom, validUntil, enabled } = data;
      if (code !== undefined) {
        const normalizedCode = code.trim().toUpperCase();
        if (normalizedCode !== gift.code) {
          const exists = await Gift.findOne({ code: normalizedCode, _id: { $ne: gift._id } }).select('_id').lean();
          if (exists) {
            throw new AppError('Code already exists', 409, 'ERR_GIFT_CODE_EXISTS');
          }
          gift.code = normalizedCode;
        }
      }
      if (description !== undefined) gift.description = description;
      if (maxRedemptions !== undefined) gift.maxRedemptions = Math.min(1_000_000, Math.max(0, parseInt(maxRedemptions, 10) || 0));
      if (validFrom !== undefined) gift.validFrom = parseDate(validFrom);
      if (validUntil !== undefined) gift.validUntil = parseDate(validUntil);
      assertValidGiftDates(gift.validFrom ? new Date(gift.validFrom) : null, gift.validUntil ? new Date(gift.validUntil) : null);
      if (enabled !== undefined) gift.enabled = !!enabled;

      if (rewards !== undefined) {
        const hourlyOnly = isHourlyMode(await getSettings());
        if (hourlyOnly && (hasNonEmptyGiftResources(rewards.resources) || hasNonEmptyGiftPlans(rewards.planIds))) {
          throw AppError.forbidden('Resource and plan gifts are disabled in hourly mode', 'ERR_FEATURE_DISABLED_IN_HOURLY_MODE');
        }
        if (!gift.rewards) gift.rewards = {};
        if (rewards.coins !== undefined) gift.rewards.coins = Math.min(1_000_000, Math.max(0, roundCoins(Number(rewards.coins || 0))));
        if (!hourlyOnly && rewards.resources) {
          const RESOURCE_CAPS = {
            diskMb: 1_000_000_000,
            memoryMb: 1_000_000_000,
            cpuPercent: 1000,
            backups: 10_000,
            databases: 10_000,
            allocations: 10_000,
            serverSlots: 10_000,
          };
          const existingRes = pickAllowedFields(gift.rewards.resources || {}, GIFT_RESOURCE_KEYS);
          const safeResUpdates = Object.fromEntries(
            Object.entries(pickAllowedFields(rewards.resources, GIFT_RESOURCE_KEYS))
              .map(([rk, rv]) => [rk, Math.min(RESOURCE_CAPS[rk] ?? 10_000, Math.max(0, parseInt(rv || 0, 10) || 0))])
          );
          gift.rewards.resources = { ...existingRes, ...safeResUpdates };
        }
        if (!hourlyOnly && rewards.planIds !== undefined) {
          if (Array.isArray(rewards.planIds) && rewards.planIds.length > 0) {
            const plans = await Plan.find(buildIdFilter(rewards.planIds)).select('_id').lean();
            if (plans.length !== new Set(rewards.planIds).size) {
              throw AppError.badRequest('One or more plan IDs are invalid', 'ERR_INVALID_PLAN_ID');
            }
            gift.rewards.planIds = plans.map((p) => p._id);
          } else {
            gift.rewards.planIds = [];
          }
        }
        gift.markModified('rewards');
      }

      await gift.save();
      await invalidateGiftCaches(gift.publicId);

      const newGift = gift.toObject();
      const changes = computeFieldDiffs(data, originalGift, newGift);

      return { gift: formatPublicEntity(newGift, 'gift'), changes };
    }, {
      notFoundMessage: 'Gift not found',
      notFoundCode: 'ERR_GIFT_NOT_FOUND',
      errorMessage: 'Operation in progress, please wait',
      errorCode: 'ERR_CONCURRENT_TRANSACTION',
      statusCode: 409,
    });
  }

  async deleteGift(id) {
    return withEntityLock(Gift, id, 'admin:gift:mutation', 5000, async (canonical) => {
      const gift = await Gift.findById(canonical._id);
      if (!gift) {
        throw new AppError('Gift not found', 404, 'ERR_GIFT_NOT_FOUND');
      }

      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          await GiftRedemption.deleteMany({ gift: gift._id }, { session });
          await Gift.deleteOne({ _id: gift._id }, { session });
        });
      } finally {
        await session.endSession();
      }

      await invalidateGiftCaches(gift.publicId);
      return formatPublicEntity(gift.toObject ? gift.toObject() : gift, 'gift');
    }, {
      notFoundMessage: 'Gift not found',
      notFoundCode: 'ERR_GIFT_NOT_FOUND',
      errorMessage: 'Operation in progress, please wait',
      errorCode: 'ERR_CONCURRENT_TRANSACTION',
      statusCode: 409,
    });
  }
}

const giftsMutationServiceInstance = new GiftsMutationService();
giftsMutationServiceInstance.GiftsMutationService = GiftsMutationService;
giftsMutationServiceInstance.invalidateGiftCaches = invalidateGiftCaches;

module.exports = giftsMutationServiceInstance;
