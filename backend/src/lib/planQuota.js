const UserPlan = require('../models/UserPlan');
const Subscription = require('../models/Subscription');
const { activePlanFilter } = require('../modules/billing/billing.renewal');

const RESERVED_SUBSCRIPTION_STATUSES = ['incomplete', 'trialing', 'active', 'paused', 'past_due'];

async function hasActivePlanOrSubscription(userId, now = new Date()) {
  const [hasPlan, hasSub] = await Promise.all([
    UserPlan.exists({ userId, ...activePlanFilter(now) }),
    Subscription.exists({ userId, userPlanId: null, status: { $in: RESERVED_SUBSCRIPTION_STATUSES } }),
  ]);
  return Boolean(hasPlan || hasSub);
}

async function countReservedPlanStock(planId, now = new Date()) {
  const [plans, unlinkedSubs] = await Promise.all([
    UserPlan.countDocuments({ planId: { $eq: planId }, ...activePlanFilter(now) }),
    Subscription.countDocuments({
      planId: { $eq: planId },
      userPlanId: null,
      status: { $in: RESERVED_SUBSCRIPTION_STATUSES },
    }),
  ]);
  return plans + unlinkedSubs;
}

async function countUserReservedPlanStock(userId, planId, now = new Date()) {
  const [plans, unlinkedSubs] = await Promise.all([
    UserPlan.countDocuments({ userId: { $eq: userId }, planId: { $eq: planId }, ...activePlanFilter(now) }),
    Subscription.countDocuments({
      userId: { $eq: userId },
      planId: { $eq: planId },
      userPlanId: null,
      status: { $in: RESERVED_SUBSCRIPTION_STATUSES },
    }),
  ]);
  return plans + unlinkedSubs;
}

module.exports = {
  RESERVED_SUBSCRIPTION_STATUSES,
  hasActivePlanOrSubscription,
  countReservedPlanStock,
  countUserReservedPlanStock,
};
