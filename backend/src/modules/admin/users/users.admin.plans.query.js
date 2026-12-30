const UserPlan = require('../../../models/UserPlan');
const Subscription = require('../../../models/Subscription');
const { formatPublicEntity } = require('../../../utils/publicId');
const { formatAdminSubscription } = require('../../subscriptions/subscriptions.admin.service');
const { activePlanFilter } = require('../../billing/billing.renewal');

async function getUserPlansAndSubscriptions(userObjectId, pubUserId) {
  const [plans, subscriptions] = await Promise.all([
    UserPlan.find({ userId: userObjectId, ...activePlanFilter() })
      .populate('planId', 'name pricePerMonth pricePerYear billingOptions availableBillingCycles productContent publicId')
      .sort({ createdAt: -1 })
      .lean(),
    Subscription.find({ userId: userObjectId })
      .populate('planId', 'publicId name')
      .populate('userPlanId', 'publicId')
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const linkedSubByPlanId = new Map();
  for (const sub of subscriptions) {
    const upKey = sub.userPlanId?._id ? String(sub.userPlanId._id) : (sub.userPlanId ? String(sub.userPlanId) : null);
    if (!upKey) continue;
    const existing = linkedSubByPlanId.get(upKey);
    const isLive = ['trialing', 'active', 'paused', 'past_due'].includes(sub.status);
    if (!existing || (isLive && !['trialing', 'active', 'paused', 'past_due'].includes(existing.status))) {
      linkedSubByPlanId.set(upKey, {
        id: sub.publicId,
        provider: sub.provider,
        providerSubscriptionId: sub.providerSubscriptionId,
        billingCycle: sub.billingCycle,
        status: sub.status,
        cancelAtPeriodEnd: Boolean(sub.cancelAtPeriodEnd),
        currentPeriodEnd: sub.currentPeriodEnd || null,
      });
    }
  }

  const formattedPlans = plans.map((p) => {
    const cleanPlan = formatPublicEntity(p, 'userPlan');
    cleanPlan.userId = pubUserId;
    cleanPlan.linkedSubscription = linkedSubByPlanId.get(String(p._id)) || null;
    if (cleanPlan.planId && typeof cleanPlan.planId === 'object') {
      cleanPlan.planId = formatPublicEntity(cleanPlan.planId, 'plan');
    }
    return cleanPlan;
  });

  const formattedSubscriptions = subscriptions.map(formatAdminSubscription);
  return { plans: formattedPlans, subscriptions: formattedSubscriptions };
}

module.exports = { getUserPlansAndSubscriptions };
