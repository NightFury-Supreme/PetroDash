const User = require('../../models/User');
const Subscription = require('../../models/Subscription');
const { deleteCache, deleteCachePattern } = require('../../lib/redis');
const { writeAudit } = require('../../middleware/audit');
const { logUserActivity } = require('../../middleware/userActivity');
const { buildUserLogPaymentFields, buildAdminAuditPaymentFields } = require('../../lib/paymentProviderDetails');
const { invalidateUserCaches, invalidateUserPaymentsCaches } = require('../../utils/userCacheInvalidation');
const { safeSendEmail, buildActionUrl, formatDateTimeUtc } = require('../../lib/emailNotifications');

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
  await writeAudit(user.publicId, 'subscription.charged', 'subscription', freshSub.publicId, {
    ...buildAdminAuditPaymentFields(createdPayment, userDetails, adminDetails),
    audience: 'both',
    category: 'billing_event',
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

const TERMINAL_SUB_STATUSES = new Set(['canceled', 'expired']);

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
  const user = await User.findById(sub.userId).select('publicId username email role').lean();
  const planName = sub.planId && typeof sub.planId === 'object' ? sub.planId.name : undefined;
  const prevStatus = sub.status;
  const now = new Date();
  const incomingEnd = periodEnd && Number.isFinite(new Date(periodEnd).getTime()) ? new Date(periodEnd) : null;
  const existingEnd = sub.currentPeriodEnd && Number.isFinite(new Date(sub.currentPeriodEnd).getTime()) ? new Date(sub.currentPeriodEnd) : null;
  const bestEnd = incomingEnd && (!existingEnd || incomingEnd.getTime() > existingEnd.getTime()) ? incomingEnd : existingEnd;

  let nextStatus = status;
  let nextCancelAtPeriodEnd = cancelAtPeriodEnd;
  if (TERMINAL_SUB_STATUSES.has(prevStatus)) {
    nextStatus = prevStatus;
  } else if (nextStatus === 'incomplete' && prevStatus !== 'incomplete') {
    nextStatus = prevStatus;
  } else if (eventType === 'subscription.completed' && bestEnd && bestEnd.getTime() > now.getTime()) {
    nextStatus = prevStatus === 'active' ? 'active' : nextStatus;
    nextCancelAtPeriodEnd = true;
  }

  if (nextStatus) sub.status = nextStatus;
  if (periodStart && Number.isFinite(new Date(periodStart).getTime())) sub.currentPeriodStart = new Date(periodStart);
  if (bestEnd) sub.currentPeriodEnd = bestEnd;
  if (typeof nextCancelAtPeriodEnd === 'boolean') sub.cancelAtPeriodEnd = nextCancelAtPeriodEnd;
  if (sub.status === 'canceled' && !sub.canceledAt) sub.canceledAt = now;
  if (sub.status === 'paused') sub.pausedAt = now;
  if (sub.status === 'active') sub.pausedAt = null;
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
    if (user.email) {
      const paymentMethod = String(provider || '').charAt(0).toUpperCase() + String(provider || '').slice(1);
      const common = {
        username: user.username,
        planName: planName || 'Plan',
        subscriptionId: sub.publicId,
        paymentMethod,
        actorNote: 'via your payment provider',
        nextBillingAt: formatDateTimeUtc(sub.currentPeriodEnd),
        accessUntil: formatDateTimeUtc(sub.currentPeriodEnd),
        endedAt: formatDateTimeUtc(new Date()),
        cancelMode: sub.cancelAtPeriodEnd ? 'At period end' : 'Immediate',
        actionUrl: buildActionUrl('/shop'),
      };
      if (sub.status === 'past_due') await safeSendEmail('subscriptionPaymentFailed', user.email, common);
      else if (sub.status === 'paused') await safeSendEmail('subscriptionPaused', user.email, common);
      else if (sub.status === 'canceled') await safeSendEmail('subscriptionCanceled', user.email, common);
      else if (sub.status === 'expired') await safeSendEmail('subscriptionExpired', user.email, common);
      else if (sub.status === 'active' && (prevStatus === 'paused' || prevStatus === 'past_due')) {
        await safeSendEmail('subscriptionResumed', user.email, common);
      }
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
