const Gift = require('../../models/Gift');
const GiftRedemption = require('../../models/GiftRedemption');
const Plan = require('../../models/Plan');
const UserPlan = require('../../models/UserPlan');
const { flattenPlanResources, getPlanCoinBonus, addMonthsClamped } = require('../../lib/planResources');
const { roundCoins } = require('../billing/billing.pricing');
const AppError = require('../../utils/AppError');

const RES_KEYS = ['diskMb', 'memoryMb', 'cpuPercent', 'backups', 'databases', 'allocations', 'serverSlots'];

function hasEligibleReward(rewards, hourlyOnly) {
  if (typeof rewards.coins === 'number' && rewards.coins > 0) return true;
  if (hourlyOnly) return false;
  const r = rewards.resources || {};
  if (RES_KEYS.some((k) => Number(r[k] || 0) > 0)) return true;
  return Array.isArray(rewards.planIds) && rewards.planIds.length > 0;
}

function assertGiftRedeemable(gift, now, hourlyOnly) {
  if (!gift || !gift.enabled) throw AppError.notFound('Invalid or disabled gift code', 'ERR_GIFT_INVALID');
  if (gift.validFrom && now < gift.validFrom) throw AppError.badRequest('Gift code not active yet', 'ERR_GIFT_NOT_ACTIVE');
  if (gift.validUntil && now > gift.validUntil) throw AppError.badRequest('Gift code has expired', 'ERR_GIFT_EXPIRED');
  if (gift.maxRedemptions && gift.redeemedCount >= gift.maxRedemptions) {
    throw AppError.badRequest('Gift code limit reached', 'ERR_GIFT_LIMIT_REACHED');
  }
  if (!hasEligibleReward(gift.rewards || {}, hourlyOnly)) {
    throw AppError.badRequest('This gift has no redeemable rewards in the current billing mode', 'ERR_GIFT_UNAVAILABLE_IN_MODE');
  }
}

async function applyGiftPlans(user, planIds, session) {
  const appliedPlans = [];
  for (const pid of planIds) {
    const plan = await Plan.findById(pid).session(session);
    if (!plan) continue;
    const now = new Date();
    const isLifetime = Boolean(plan.billingOptions?.lifetime);
    const expiresAt = isLifetime ? null : addMonthsClamped(now, 1);
    const [sub] = await UserPlan.create(
      [
        {
          userId: user._id,
          planId: plan._id,
          purchaseDate: now,
          expiresAt,
          status: 'active',
          billingCycle: isLifetime ? 'lifetime' : 'monthly',
          amount: plan.pricePerMonth || 0,
          resources: flattenPlanResources(plan),
          benefitsApplied: true,
          isRenewable: Boolean(plan.billingOptions?.renewable),
          isLifetime,
        },
      ],
      { session }
    );
    user.coins = roundCoins(Number(user.coins || 0) + getPlanCoinBonus(plan));
    appliedPlans.push({
      planId: plan.publicId,
      name: plan.name,
      subscriptionId: sub.publicId,
      lifetime: isLifetime,
      expiresAt,
    });
  }
  return appliedPlans;
}

async function assertNotRedeemed(giftId, userObjectId, session = null) {
  const q = GiftRedemption.exists({ gift: giftId, user: userObjectId });
  if (session) q.session(session);
  if (await q) {
    throw AppError.badRequest('You have already redeemed this gift code', 'ERR_GIFT_ALREADY_REDEEMED');
  }
}

async function fetchUserGiftsList(userId, { isPaginated, page, pageSize, status }) {
  const now = new Date();
  const baseQuery = { createdBy: userId };
  const activeCondition = {
    $and: [
      { enabled: true },
      { $or: [{ validUntil: { $exists: false } }, { validUntil: null }, { validUntil: { $gt: now } }] },
      {
        $or: [
          { maxRedemptions: { $exists: false } },
          { maxRedemptions: null },
          { maxRedemptions: { $lte: 0 } },
          { $expr: { $lt: [{ $ifNull: ['$redeemedCount', 0] }, '$maxRedemptions'] } },
        ],
      },
    ],
  };

  let query = { ...baseQuery };
  if (status === 'active') query = { $and: [baseQuery, activeCondition] };
  else if (status === 'inactive') query = { $and: [baseQuery, { $nor: [activeCondition] }] };

  const projection = 'publicId code description rewards maxRedemptions redeemedCount validFrom validUntil enabled createdAt';
  if (isPaginated) {
    const skip = (page - 1) * pageSize;
    const [gifts, total, activeCount, totalCount] = await Promise.all([
      Gift.find(query).select(projection).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean(),
      Gift.countDocuments(query),
      Gift.countDocuments({ $and: [baseQuery, activeCondition] }),
      Gift.countDocuments(baseQuery),
    ]);
    return { gifts, meta: { total, page, pageSize, activeCount, inactiveCount: totalCount - activeCount } };
  }

  const gifts = await Gift.find(query).select(projection).sort({ createdAt: -1 }).lean();
  return { gifts, meta: null };
}

module.exports = {
  RES_KEYS,
  hasEligibleReward,
  assertGiftRedeemable,
  applyGiftPlans,
  assertNotRedeemed,
  fetchUserGiftsList,
};
