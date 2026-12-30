const User = require('../../models/User');
const Subscription = require('../../models/Subscription');
const { getRazorpayConfig, getRazorpayClient, verifySubscriptionSignature, extractRazorpaySettlement } = require('../../lib/razorpay');
const { getCache, setCache } = require('../../lib/redis');
const { withEntityLock } = require('../../lib/entityLock');
const { writeAudit } = require('../../middleware/audit');
const { logUserActivity } = require('../../middleware/userActivity');
const { buildIdFilter } = require('../../utils/publicId');
const { getCurrencyDecimals } = require('../../config/currencies');
const { safeSendEmail, buildActionUrl, formatDateTimeUtc } = require('../../lib/emailNotifications');
const AppError = require('../../utils/AppError');
const {
  RAZORPAY_PAY_ID_REGEX,
  normalizePayPalStatus,
  isValidProviderSubId,
  inferProviderFromSubId,
} = require('./subscriptions.constants');
const {
  fetchProviderSubscription,
  fetchPayPalSubscriptionTransactions,
  pauseProviderSubscription,
  resumeProviderSubscription,
  cancelProviderSubscription,
} = require('./subscriptions.remote');
const {
  invalidateSubscriptionCaches,
  fulfillSubscriptionCharge,
  applySubscriptionStatusEvent,
} = require('./subscriptions.fulfill');

function formatSubscriptionDto(sub) {
  const planObj = sub.planId && typeof sub.planId === 'object'
    ? {
        id: sub.planId.publicId,
        name: sub.planId.name,
        pricePerMonth: sub.planId.pricePerMonth,
        productContent: sub.planId.productContent || null,
      }
    : null;
  return {
    id: sub.publicId,
    provider: sub.provider,
    providerSubscriptionId: sub.providerSubscriptionId,
    billingCycle: sub.billingCycle,
    status: sub.status,
    amount: sub.amount,
    currency: sub.currency,
    firstCycleAmount: sub.firstCycleAmount,
    couponCode: sub.couponCode || null,
    discountAmount: sub.discountAmount || 0,
    baseAmount: sub.baseAmount,
    baseCurrency: sub.baseCurrency,
    exchangeRate: sub.exchangeRate,
    currentPeriodStart: sub.currentPeriodStart,
    currentPeriodEnd: sub.currentPeriodEnd,
    cycleCount: sub.cycleCount || 0,
    cancelAtPeriodEnd: Boolean(sub.cancelAtPeriodEnd),
    canceledAt: sub.canceledAt || null,
    pausedAt: sub.pausedAt || null,
    lastPaymentId: sub.lastPaymentPublicId || null,
    plan: planObj,
    createdAt: sub.createdAt,
  };
}

async function listMySubscriptions(userId) {
  const user = await User.findOne(buildIdFilter(userId)).select('_id publicId').lean();
  if (!user) return [];
  const cacheKey = `subscriptions:mine:${user.publicId}`;
  const cached = await getCache(cacheKey);
  if (cached) return cached;
  const list = await Subscription.find({ userId: user._id })
    .populate('planId', 'name publicId pricePerMonth productContent')
    .sort({ createdAt: -1 })
    .lean();
  const formatted = list.map(formatSubscriptionDto);
  await setCache(cacheKey, formatted, 30);
  return formatted;
}

async function confirmSubscription(userId, payload, req) {
  const user = await User.findOne(buildIdFilter(userId)).select('_id publicId username email role').lean();
  if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

  const cleanSubId = String(payload.subscriptionId || '').trim();
  const rawProvider = payload.provider || inferProviderFromSubId(cleanSubId);
  const safeProvider = rawProvider === 'razorpay' ? 'razorpay' : rawProvider === 'paypal' ? 'paypal' : null;
  if (!safeProvider || !isValidProviderSubId(safeProvider, cleanSubId)) {
    throw AppError.badRequest('Invalid subscription ID format', 'ERR_INVALID_SUBSCRIPTION_ID');
  }

  const sub = await Subscription.findOne({
    provider: { $eq: safeProvider },
    providerSubscriptionId: { $eq: cleanSubId },
  });
  if (!sub || String(sub.userId) !== String(user._id)) {
    throw AppError.notFound('Subscription not found', 'ERR_SUBSCRIPTION_NOT_FOUND');
  }

  let paymentId = sub.lastPaymentPublicId || null;
  let chargedNow = false;
  if (sub.provider === 'razorpay') {
    const rzpPayId = String(payload.razorpay_payment_id || '').trim();
    const rzpSig = String(payload.razorpay_signature || '').trim();
    if (!RAZORPAY_PAY_ID_REGEX.test(rzpPayId) || !rzpSig) {
      throw AppError.badRequest('Missing Razorpay subscription verification fields', 'ERR_INVALID_SIGNATURE');
    }
    const cfg = await getRazorpayConfig();
    if (!verifySubscriptionSignature(rzpPayId, cleanSubId, rzpSig, cfg.keySecret)) {
      throw AppError.badRequest('Invalid Razorpay subscription signature', 'ERR_INVALID_SIGNATURE');
    }
    const client = getRazorpayClient(cfg);
    const payEntity = await client.payments.fetch(rzpPayId);
    if (!payEntity || String(payEntity.status || '').toLowerCase() !== 'captured') {
      throw AppError.badRequest('Subscription payment is not captured yet', 'ERR_PAYMENT_INCOMPLETE');
    }
    let linkedSubId = payEntity.subscription_id ? String(payEntity.subscription_id).trim() : '';
    if (!linkedSubId && payEntity.invoice_id) {
      const inv = await client.invoices.fetch(String(payEntity.invoice_id));
      linkedSubId = inv?.subscription_id ? String(inv.subscription_id).trim() : '';
    }
    if (!linkedSubId || linkedSubId !== cleanSubId) {
      throw AppError.badRequest('Payment does not belong to this subscription', 'ERR_PAYMENT_MISMATCH');
    }
    const curr = String(payEntity.currency || sub.currency).toUpperCase();
    const decimals = getCurrencyDecimals(curr);
    const majorAmount = Number((Number(payEntity.amount || 0) / (10 ** decimals)).toFixed(decimals));
    const remoteSub = await fetchProviderSubscription('razorpay', cleanSubId);
    const settlement = extractRazorpaySettlement(payEntity);
    const captureData = {
      id: cleanSubId,
      purchase_units: [{ payments: { captures: [{ id: rzpPayId, status: 'COMPLETED', amount: { value: majorAmount, currency_code: curr } }] } }],
    };
    Object.defineProperty(captureData, '_razorpayEntity', { value: payEntity, enumerable: false });
    const res = await fulfillSubscriptionCharge({
      subscriptionId: sub._id,
      provider: 'razorpay',
      chargeId: rzpPayId,
      amount: majorAmount,
      currency: curr,
      periodStart: remoteSub?.current_start ? new Date(remoteSub.current_start * 1000) : new Date(),
      periodEnd: remoteSub?.current_end ? new Date(remoteSub.current_end * 1000) : null,
      rawCaptureData: captureData,
      settlementAmount: settlement?.settlementAmount ?? null,
      settlementCurrency: settlement?.settlementCurrency ?? null,
    });
    if (!res?.success) throw AppError.badRequest(res?.error || 'Failed to confirm subscription', 'ERR_SUBSCRIPTION_CONFIRM_FAILED');
    paymentId = res.paymentId || paymentId;
    chargedNow = !res.alreadyProcessed;
  } else {
    const remote = await fetchProviderSubscription('paypal', cleanSubId);
    const mapped = normalizePayPalStatus(remote?.status);
    const periodStart = remote?.billing_info?.last_payment?.time ? new Date(remote.billing_info.last_payment.time) : new Date();
    const periodEnd = remote?.billing_info?.next_billing_time ? new Date(remote.billing_info.next_billing_time) : null;
    await applySubscriptionStatusEvent({
      provider: 'paypal',
      providerSubscriptionId: cleanSubId,
      status: mapped,
      periodStart,
      periodEnd,
      eventType: 'confirm',
    });
    if (mapped === 'active' && sub.cycleCount === 0) {
      const startIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const endIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const txs = await fetchPayPalSubscriptionTransactions(cleanSubId, startIso, endIso).catch((err) => {
        process.stderr.write(`[Subscriptions] PayPal tx lookup failed for ${cleanSubId}: ${err?.message || err}\n`);
        return [];
      });
      const completedTx = txs.find((t) => String(t?.status || '').toUpperCase() === 'COMPLETED' && t?.id);
      if (completedTx) {
        const txAmt = Number(completedTx.amount_with_breakdown?.gross_amount?.value ?? sub.firstCycleAmount ?? sub.amount);
        const txCurr = String(completedTx.amount_with_breakdown?.gross_amount?.currency_code || sub.currency).toUpperCase();
        const txTime = completedTx.time ? new Date(completedTx.time) : periodStart;
        const res = await fulfillSubscriptionCharge({
          subscriptionId: sub._id,
          provider: 'paypal',
          chargeId: String(completedTx.id),
          amount: txAmt,
          currency: txCurr,
          periodStart: txTime,
          periodEnd,
        });
        if (res?.paymentId) paymentId = res.paymentId;
        if (res?.success && !res.alreadyProcessed) chargedNow = true;
      }
    }
  }

  if (!chargedNow) {
    await writeAudit(req, 'subscription.confirm', 'subscription', sub.publicId, {
      audience: 'both',
      category: 'billing_event',
      targetUserId: user.publicId,
      subscriptionId: sub.publicId,
      provider: safeProvider,
      providerSubscriptionId: cleanSubId,
      status: sub.status,
    });
  }
  return { ok: true, subscriptionId: sub.publicId, paymentId };
}

async function changeOwnedStatus(userId, publicId, action, req) {
  return withEntityLock(Subscription, publicId, 'subscription:mutate', 10000, async (canon) => {
    const user = await User.findOne(buildIdFilter(userId)).select('_id publicId username email role').lean();
    if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
    const sub = await Subscription.findOne({ _id: canon._id, userId: user._id }).populate('planId', 'publicId name');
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

    const planName = sub.planId && typeof sub.planId === 'object' ? sub.planId.name : null;
    await writeAudit(user.publicId, `subscription.${action}`, 'subscription', sub.publicId, {
      audience: 'both',
      category: 'billing_event',
      actorRole: user.role || 'user',
      actorUsername: user.username,
      targetUserId: user.publicId,
      subscriptionId: sub.publicId,
      planName: planName || undefined,
      billingCycle: sub.billingCycle,
      provider: sub.provider,
      providerSubscriptionId: sub.providerSubscriptionId,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      changes: { status: { old: prevStatus, new: sub.status } },
    });
    await logUserActivity(req, `subscription.${action}`, {
      audience: 'user',
      subscriptionId: sub.publicId,
      planName: planName || undefined,
      billingCycle: sub.billingCycle,
      provider: sub.provider,
      status: sub.status,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    });
    await invalidateSubscriptionCaches(user.publicId);
    if (user.email) {
      const emailData = {
        username: user.username,
        planName: planName || 'Plan',
        subscriptionId: sub.publicId,
        paymentMethod: String(sub.provider || '').charAt(0).toUpperCase() + String(sub.provider || '').slice(1),
        actorNote: 'by you',
        nextBillingAt: formatDateTimeUtc(sub.currentPeriodEnd),
        cancelMode: 'At period end',
        accessUntil: formatDateTimeUtc(sub.currentPeriodEnd),
        actionUrl: buildActionUrl('/shop'),
      };
      const key = action === 'pause' ? 'subscriptionPaused' : action === 'resume' ? 'subscriptionResumed' : 'subscriptionCanceled';
      await safeSendEmail(key, user.email, emailData);
    }
    return formatSubscriptionDto(sub);
  }, {
    notFoundMessage: 'Subscription not found',
    notFoundCode: 'ERR_SUBSCRIPTION_NOT_FOUND',
    errorMessage: 'Subscription update already in progress',
    errorCode: 'ERR_OPERATION_IN_PROGRESS',
  });
}

module.exports = {
  formatSubscriptionDto,
  listMySubscriptions,
  confirmSubscription,
  changeOwnedStatus,
};
