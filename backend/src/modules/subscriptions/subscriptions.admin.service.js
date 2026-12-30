const Subscription = require('../../models/Subscription');
const User = require('../../models/User');
const { getOrSetCache } = require('../../lib/redis');
const { withEntityLock } = require('../../lib/entityLock');
const { writeAudit } = require('../../middleware/audit');
const { logUserActivity } = require('../../middleware/userActivity');
const { escapeRegex } = require('../../utils/safeFields');
const { safeSendEmail, buildActionUrl, formatDateTimeUtc } = require('../../lib/emailNotifications');
const AppError = require('../../utils/AppError');
const {
  pauseProviderSubscription,
  resumeProviderSubscription,
  cancelProviderSubscription,
} = require('./subscriptions.remote');
const { invalidateSubscriptionCaches } = require('./subscriptions.fulfill');

function formatAdminSubscription(sub) {
  return {
    id: sub.publicId,
    provider: sub.provider,
    providerSubscriptionId: sub.providerSubscriptionId,
    billingCycle: sub.billingCycle,
    status: sub.status,
    amount: sub.amount,
    currency: sub.currency,
    baseAmount: sub.baseAmount,
    baseCurrency: sub.baseCurrency,
    exchangeRate: sub.exchangeRate,
    couponCode: sub.couponCode || null,
    discountAmount: sub.discountAmount || 0,
    currentPeriodStart: sub.currentPeriodStart,
    currentPeriodEnd: sub.currentPeriodEnd,
    cycleCount: sub.cycleCount || 0,
    cancelAtPeriodEnd: Boolean(sub.cancelAtPeriodEnd),
    canceledAt: sub.canceledAt || null,
    lastPaymentId: sub.lastPaymentPublicId || null,
    user: sub.userId && typeof sub.userId === 'object'
      ? { id: sub.userId.publicId, username: sub.userId.username, email: sub.userId.email }
      : null,
    plan: sub.planId && typeof sub.planId === 'object'
      ? { id: sub.planId.publicId, name: sub.planId.name }
      : null,
    createdAt: sub.createdAt,
  };
}

const ADMIN_SUB_STATUS_MAP = Object.freeze({
  incomplete: 'incomplete',
  active: 'active',
  paused: 'paused',
  past_due: 'past_due',
  canceled: 'canceled',
  expired: 'expired',
});
const ADMIN_SUB_PROVIDER_MAP = Object.freeze({
  paypal: 'paypal',
  razorpay: 'razorpay',
});

async function listAdminSubscriptions({ page = 1, pageSize = 20, status = 'all', provider = 'all', q = '' }) {
  const safeStatus = typeof status === 'string' && Object.prototype.hasOwnProperty.call(ADMIN_SUB_STATUS_MAP, status)
    ? ADMIN_SUB_STATUS_MAP[status]
    : null;
  const safeProvider = typeof provider === 'string' && Object.prototype.hasOwnProperty.call(ADMIN_SUB_PROVIDER_MAP, provider)
    ? ADMIN_SUB_PROVIDER_MAP[provider]
    : null;
  const cleanQ = typeof q === 'string' ? q.trim() : '';
  const cacheKey = `admin:subscriptions:${page}:${pageSize}:${safeStatus || 'all'}:${safeProvider || 'all'}:${encodeURIComponent(cleanQ)}`;
  return getOrSetCache(cacheKey, async () => {
    const filter = {};
    if (safeStatus) filter.status = { $eq: safeStatus };
    if (safeProvider) filter.provider = { $eq: safeProvider };
    if (cleanQ) {
      const escaped = escapeRegex(cleanQ);
      const users = await User.find({
        $or: [
          { username: { $regex: escaped, $options: 'i' } },
          { email: { $regex: escaped, $options: 'i' } },
          { publicId: { $eq: cleanQ } },
        ],
      }).select('_id').limit(50).lean();
      const or = [
        { publicId: { $eq: cleanQ } },
        { providerSubscriptionId: { $regex: escaped, $options: 'i' } },
      ];
      if (users.length > 0) or.push({ userId: { $in: users.map((u) => u._id) } });
      filter.$or = or;
    }

    const skip = (page - 1) * pageSize;
    const [rows, total, countsAgg] = await Promise.all([
      Subscription.find(filter)
        .populate('userId', 'publicId username email')
        .populate('planId', 'publicId name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean(),
      Subscription.countDocuments(filter),
      Subscription.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    ]);

    const summary = { active: 0, paused: 0, pastDue: 0, canceled: 0, incomplete: 0, expired: 0 };
    for (const c of countsAgg) {
      if (c._id === 'past_due') summary.pastDue = c.count;
      else if (c._id in summary) summary[c._id] = c.count;
    }

    return {
      data: rows.map(formatAdminSubscription),
      summary,
      pagination: {
        total,
        page,
        pageSize,
        pages: Math.ceil(total / pageSize) || 1,
      },
    };
  }, 20);
}

async function adminChangeSubscriptionStatus(publicId, action, req) {
  return withEntityLock(Subscription, publicId, 'subscription:mutate', 10000, async (canon) => {
    const sub = await Subscription.findById(canon._id)
      .populate('userId', 'publicId username email')
      .populate('planId', 'publicId name');
    if (!sub) throw AppError.notFound('Subscription not found', 'ERR_SUBSCRIPTION_NOT_FOUND');

    const prevStatus = sub.status;
    if (action === 'pause') {
      if (sub.status !== 'active') throw AppError.badRequest('Only active subscriptions can be paused', 'ERR_SUBSCRIPTION_INVALID_STATE');
      await pauseProviderSubscription(sub.provider, sub.providerSubscriptionId);
      sub.status = 'paused';
      sub.pausedAt = new Date();
    } else if (action === 'resume') {
      if (sub.status !== 'paused') throw AppError.badRequest('Only paused subscriptions can be resumed', 'ERR_SUBSCRIPTION_INVALID_STATE');
      await resumeProviderSubscription(sub.provider, sub.providerSubscriptionId);
      sub.status = 'active';
      sub.pausedAt = null;
    } else if (action === 'cancel') {
      if (sub.status === 'canceled' || sub.status === 'expired' || sub.cancelAtPeriodEnd) {
        throw AppError.badRequest('Subscription is already cancelled', 'ERR_SUBSCRIPTION_INVALID_STATE');
      }
      await cancelProviderSubscription(sub.provider, sub.providerSubscriptionId, { atPeriodEnd: true });
      sub.cancelAtPeriodEnd = true;
      sub.canceledAt = new Date();
    }
    await sub.save();

    const targetUserId = sub.userId?.publicId || null;
    const planName = sub.planId && typeof sub.planId === 'object' ? sub.planId.name : undefined;
    await writeAudit(req, `admin.subscription.${action}`, 'subscription', sub.publicId, {
      audience: 'admin',
      category: 'admin_activity',
      targetUserId,
      subscriptionId: sub.publicId,
      planName,
      billingCycle: sub.billingCycle,
      provider: sub.provider,
      providerSubscriptionId: sub.providerSubscriptionId,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      changes: { status: { old: prevStatus, new: sub.status } },
    });
    if (targetUserId) {
      await logUserActivity(req, `subscription.${action}`, {
        audience: 'user',
        subscriptionId: sub.publicId,
        planName,
        billingCycle: sub.billingCycle,
        provider: sub.provider,
        status: sub.status,
        cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      }, targetUserId);
    }
    await invalidateSubscriptionCaches(targetUserId);
    if (sub.userId?.email) {
      const emailData = {
        username: sub.userId.username || 'User',
        planName: planName || 'Plan',
        subscriptionId: sub.publicId,
        paymentMethod: String(sub.provider || '').charAt(0).toUpperCase() + String(sub.provider || '').slice(1),
        actorNote: 'by an administrator',
        nextBillingAt: formatDateTimeUtc(sub.currentPeriodEnd),
        cancelMode: 'At period end',
        accessUntil: formatDateTimeUtc(sub.currentPeriodEnd),
        actionUrl: buildActionUrl('/shop'),
      };
      const key = action === 'pause' ? 'subscriptionPaused' : action === 'resume' ? 'subscriptionResumed' : 'subscriptionCanceled';
      await safeSendEmail(key, sub.userId.email, emailData);
    }
    return formatAdminSubscription(sub);
  }, {
    notFoundMessage: 'Subscription not found',
    notFoundCode: 'ERR_SUBSCRIPTION_NOT_FOUND',
    errorMessage: 'Subscription update already in progress',
    errorCode: 'ERR_OPERATION_IN_PROGRESS',
  });
}

module.exports = {
  formatAdminSubscription,
  listAdminSubscriptions,
  adminChangeSubscriptionStatus,
};
