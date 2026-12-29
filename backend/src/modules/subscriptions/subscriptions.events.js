const User = require('../../models/User');
const Subscription = require('../../models/Subscription');
const { deleteCache, deleteCachePattern } = require('../../lib/redis');
const { writeAudit } = require('../../middleware/audit');
const { logUserActivity } = require('../../middleware/userActivity');
const { buildUserLogPaymentFields, buildAdminAuditPaymentFields } = require('../../lib/paymentProviderDetails');
const { invalidateUserCaches, invalidateUserPaymentsCaches } = require('../../utils/userCacheInvalidation');

async function invalidateSubscriptionCaches(userPublicId) {
  const ops = [
    deleteCache('admin:ledger'),
    deleteCachePattern('admin:ledger:*'),
    deleteCachePattern('admin:subscriptions:*'),
  ];
  if (userPublicId) {
    ops.push(
      deleteCache(`subscriptions:mine:${userPublicId}`),
      invalidateUserPaymentsCaches(userPublicId),
      invalidateUserCaches(userPublicId)
    );
  }
  await Promise.allSettled(ops);
}

async function writeSubscriptionChargeAudits({ user, plan, createdPayment, freshSub, cycleNumber, userDetails, adminDetails, changes }) {
  await writeAudit(user.publicId, 'admin.subscription.charged', 'subscription', freshSub.publicId, {
    ...buildAdminAuditPaymentFields(createdPayment, userDetails, adminDetails),
    audience: 'admin',
    category: 'admin_activity',
    actorRole: user.role || 'user',
    actorUsername: user.username,
    targetUserId: user.publicId,
    planId: plan.publicId,
    planName: plan.name,
    billingCycle: freshSub.billingCycle,
    cycleNumber,
    providerSubscriptionId: freshSub.providerSubscriptionId,
    changes,
  });

  await logUserActivity(
    {
      ip: freshSub.meta?.ip || 'unknown',
      headers: { 'user-agent': freshSub.meta?.userAgent || 'unknown' },
      user: { publicId: user.publicId, role: 'user', username: user.username },
      get: (h) => (h.toLowerCase() === 'user-agent' ? (freshSub.meta?.userAgent || 'unknown') : null),
    },
    'subscription.charged',
    {
      audience: 'user',
      subscriptionId: freshSub.publicId,
      planName: plan.name,
      billingCycle: freshSub.billingCycle,
      cycleNumber,
      ...buildUserLogPaymentFields(createdPayment, userDetails),
      changes,
    },
    user.publicId
  );
}

async function applySubscriptionStatusEvent({
  provider,
  providerSubscriptionId,
  status,
  periodStart = null,
  periodEnd = null,
  cancelAtPeriodEnd = undefined,
  eventType = '',
}) {
  const sub = await Subscription.findOne({ provider, providerSubscriptionId }).populate('planId', 'name publicId');
  if (!sub) return { found: false };
  const user = await User.findById(sub.userId).select('publicId username role').lean();
  const planName = sub.planId && typeof sub.planId === 'object' ? sub.planId.name : undefined;
  const prevStatus = sub.status;
  if (status) sub.status = status;
  if (periodStart && Number.isFinite(new Date(periodStart).getTime())) sub.currentPeriodStart = new Date(periodStart);
  if (periodEnd && Number.isFinite(new Date(periodEnd).getTime())) sub.currentPeriodEnd = new Date(periodEnd);
  if (typeof cancelAtPeriodEnd === 'boolean') sub.cancelAtPeriodEnd = cancelAtPeriodEnd;
  if (status === 'canceled' && !sub.canceledAt) sub.canceledAt = new Date();
  if (status === 'paused') sub.pausedAt = new Date();
  if (status === 'active') sub.pausedAt = null;
  await sub.save();

  if (user?.publicId && prevStatus !== sub.status) {
    await writeAudit('system', 'admin.subscription.status_changed', 'subscription', sub.publicId, {
      audience: 'admin',
      category: 'admin_activity',
      targetUserId: user.publicId,
      subscriptionId: sub.publicId,
      planName,
      billingCycle: sub.billingCycle,
      provider,
      providerSubscriptionId,
      eventType,
      changes: { status: { old: prevStatus, new: sub.status } },
    });
    if (['past_due', 'paused', 'canceled', 'expired'].includes(sub.status)) {
      await writeAudit('system', 'subscription.status_changed', 'subscription', sub.publicId, {
        audience: 'user',
        category: 'billing_event',
        targetUserId: user.publicId,
        subscriptionId: sub.publicId,
        planName,
        billingCycle: sub.billingCycle,
        provider,
        status: sub.status,
      });
    }
  }
  await invalidateSubscriptionCaches(user?.publicId || null);
  return { found: true, subscriptionId: sub.publicId, status: sub.status };
}

module.exports = {
  invalidateSubscriptionCaches,
  writeSubscriptionChargeAudits,
  applySubscriptionStatusEvent,
};
