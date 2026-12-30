const mongoose = require('mongoose');
const crypto = require('crypto');
const Gift = require('../../models/Gift');
const User = require('../../models/User');
const GiftRedemption = require('../../models/GiftRedemption');
const CoinTransaction = require('../../models/CoinTransaction');
const { acquireLock, releaseLock, getOrSetCache, deleteCachePattern } = require('../../lib/redis');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const { calculateUserTotalResources } = require('../../utils/resourceCalculator');
const { formatPublicEntity, buildIdFilter } = require('../../utils/publicId');
const { invalidateGiftCaches } = require('../admin/gifts/gifts.service');
const { getSettings } = require('../../lib/settings');
const { isHourlyMode, roundCoins } = require('../billing/billing.pricing');
const { safeSendEmail, formatResourcesSummary } = require('../../lib/emailNotifications');
const AppError = require('../../utils/AppError');
const {
  RES_KEYS,
  assertGiftRedeemable,
  applyGiftPlans,
  assertNotRedeemed,
  fetchUserGiftsList,
} = require('./gift.helpers');

async function invalidateUserMineGiftCaches(publicId) {
  if (!publicId) return;
  await deleteCachePattern(`gifts:mine:${publicId}*`);
}

class GiftService {
  async createGift(userId, { coins, maxRedemptions, expiresInDays, description }) {
    const lockKey = `gift:create:${userId}`;
    const lockToken = await acquireLock(lockKey, 5000);
    if (!lockToken) {
      throw AppError.conflict('Operation in progress, please wait', 'ERR_CONCURRENT_TRANSACTION');
    }

    try {
      const userDoc = await User.findOne(buildIdFilter(userId)).select('_id publicId username').lean();
      if (!userDoc) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

      const totalCost = roundCoins(coins * maxRedemptions);
      const activeCount = await Gift.countDocuments({ createdBy: userDoc._id, source: 'user', enabled: true });
      if (activeCount >= 50) throw AppError.badRequest('Too many active codes', 'ERR_TOO_MANY_ACTIVE_CODES');

      let code = '';
      for (let i = 0; i < 5; i += 1) {
        const c = `G${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
        if (!(await Gift.exists({ code: c }))) {
          code = c;
          break;
        }
      }
      if (!code) throw AppError.internal('Failed to generate gift code', 'ERR_FAILED_TO_GENERATE_CODE');

      const validUntil = new Date();
      validUntil.setDate(validUntil.getDate() + expiresInDays);

      let gift;
      let user;
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          user = await User.findOneAndUpdate(
            { _id: userDoc._id, coins: { $gte: totalCost } },
            [{ $set: { coins: { $round: [{ $subtract: ['$coins', totalCost] }, 6] } } }],
            { returnDocument: 'after', session }
          );
          if (!user) {
            throw AppError.badRequest(
              `Insufficient coins. Creating a gift code for ${maxRedemptions} users with ${coins} coins requires ${totalCost} coins in total.`,
              'ERR_INSUFFICIENT_COINS',
              { total: totalCost, coins, users: maxRedemptions }
            );
          }

          const [createdGift] = await Gift.create(
            [
              {
                code,
                description: description || `Gift from ${user.username || 'User'}`,
                rewards: { coins, resources: {}, planIds: [] },
                maxRedemptions,
                validFrom: new Date(),
                validUntil,
                enabled: true,
                createdBy: userDoc._id,
                source: 'user',
              },
            ],
            { session }
          );
          gift = createdGift;

          await CoinTransaction.create(
            [
              {
                userId: userDoc._id,
                type: 'gift_create',
                amount: -totalCost,
                balanceAfter: roundCoins(user.coins || 0),
                description: `Created gift code ${code}`,
                meta: { giftId: gift.publicId, code, coinsPerUser: coins, maxRedemptions },
              },
            ],
            { session }
          );
        });
      } finally {
        await session.endSession();
      }

      await Promise.allSettled([
        invalidateUserCaches(userDoc.publicId),
        invalidateUserMineGiftCaches(userDoc.publicId),
        invalidateGiftCaches(),
      ]);

      return {
        gift: formatPublicEntity(gift.toObject ? gift.toObject() : gift, 'gift'),
        user: formatPublicEntity(user.toObject ? user.toObject() : user, 'user'),
        totalCost,
      };
    } finally {
      await releaseLock(lockKey, lockToken);
    }
  }

  async getUserGifts(userId, { paginate, page, pageSize, status }) {
    const isPaginated = paginate === 'true';
    const user = await User.findOne(buildIdFilter(userId)).select('_id publicId').lean();
    if (!user) {
      return isPaginated ? { data: [], meta: { total: 0, page, pageSize, activeCount: 0, inactiveCount: 0 } } : [];
    }

    const cacheKey = isPaginated ? `gifts:mine:${user.publicId}:${page}:${pageSize}:${status || 'all'}` : `gifts:mine:${user.publicId}`;
    return getOrSetCache(cacheKey, async () => {
      const { gifts, meta } = await fetchUserGiftsList(user._id, { isPaginated, page, pageSize, status });
      const formatted = gifts.map((g) => formatPublicEntity(g));
      return isPaginated ? { data: formatted, meta } : formatted;
    }, 30);
  }

  async redeemGift(userId, code) {
    const userDoc = await User.findOne(buildIdFilter(userId)).select('_id publicId').lean();
    if (!userDoc) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

    const codeUpper = code.toUpperCase();
    const existingGift = await Gift.findOne({ code: codeUpper }).lean();
    const hourlyOnly = isHourlyMode(await getSettings());
    assertGiftRedeemable(existingGift, new Date(), hourlyOnly);
    await assertNotRedeemed(existingGift._id, userDoc._id);

    const lockKey = `gift:redeem:${codeUpper}`;
    const lockToken = await acquireLock(lockKey, 3000);
    if (!lockToken) {
      throw AppError.conflict('Operation in progress, please wait', 'ERR_CONCURRENT_TRANSACTION');
    }

    try {
      let result;
      let recipient = null;
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const gift = await Gift.findOne({ code: codeUpper }).session(session);
          assertGiftRedeemable(gift, new Date(), hourlyOnly);
          await assertNotRedeemed(gift._id, userDoc._id, session);

          const user = await User.findById(userDoc._id).session(session);
          if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

          const oldCoins = roundCoins(user.coins || 0);
          const oldResources = { ...(user.resources || {}) };
          const rewards = gift.rewards || {};
          const r = rewards.resources || {};
          if (typeof rewards.coins === 'number' && rewards.coins > 0) {
            user.coins = roundCoins((user.coins || 0) + rewards.coins);
          }

          user.resources = user.resources || {};
          if (!hourlyOnly) {
            RES_KEYS.forEach((k) => {
              user.resources[k] = (Number(user.resources[k]) || 0) + (Number(r[k]) || 0);
            });
          }
          user.markModified('resources');

          const planIds = !hourlyOnly && Array.isArray(rewards.planIds) ? rewards.planIds : [];
          const appliedPlans = await applyGiftPlans(user, planIds, session);
          await user.save({ session });

          const changes = {};
          if (user.coins !== oldCoins) changes.coins = { old: oldCoins, new: user.coins };
          RES_KEYS.forEach((k) => {
            if (user.resources[k] !== oldResources[k]) {
              changes[k] = { old: oldResources[k] || 0, new: user.resources[k] || 0 };
            }
          });

          if (changes.coins) {
            const delta = roundCoins(Number(changes.coins.new) - Number(changes.coins.old));
            await CoinTransaction.create(
              [
                {
                  userId: user._id,
                  type: 'gift',
                  amount: delta,
                  balanceAfter: roundCoins(changes.coins.new),
                  description: `Redeemed gift ${codeUpper}`,
                  meta: { giftId: gift.publicId, code: codeUpper },
                },
              ],
              { session }
            );
          }

          gift.redeemedCount = (gift.redeemedCount || 0) + 1;
          await gift.save({ session });
          await GiftRedemption.create([{ gift: gift._id, user: user._id }], { session });

          const formattedRewards = formatPublicEntity({
            coins: Number(rewards.coins || 0),
            resources: rewards.resources || {},
            planIds: appliedPlans.map((p) => p.planId),
          });
          const baseResources = { ...user.resources };
          const { totalResources } = await calculateUserTotalResources(user, { session });
          recipient = user.email ? { email: user.email, username: user.username } : null;

          result = {
            giftPublicId: gift.publicId,
            description: gift.description,
            rewards: formattedRewards,
            user: { coins: user.coins, resources: totalResources, baseResources },
            appliedPlans,
            changes,
            codeUpper,
          };
        });
      } finally {
        await session.endSession();
      }

      const creator = existingGift.createdBy
        ? await User.findById(existingGift.createdBy).select('publicId').lean()
        : null;
      await Promise.allSettled([
        invalidateUserCaches(userDoc.publicId),
        invalidateGiftCaches(existingGift.publicId),
        invalidateUserMineGiftCaches(userDoc.publicId),
        creator?.publicId ? invalidateUserMineGiftCaches(creator.publicId) : Promise.resolve(),
      ]);
      if (recipient?.email) {
        const parts = [];
        if (result.rewards?.coins > 0) parts.push(`+${result.rewards.coins} coins`);
        const resStr = formatResourcesSummary(result.rewards?.resources || {});
        if (resStr !== 'None') parts.push(resStr);
        if (result.appliedPlans?.length > 0) parts.push(`${result.appliedPlans.length} plan(s)`);
        await safeSendEmail('giftRedeemed', recipient.email, {
          username: recipient.username || 'User',
          code: result.codeUpper,
          rewardsSummary: parts.length > 0 ? parts.join(', ') : 'Applied',
        });
      }
      return result;
    } finally {
      await releaseLock(lockKey, lockToken);
    }
  }
}

module.exports = new GiftService();
