const mongoose = require('mongoose');
const Plan = require('../models/Plan');
const User = require('../models/User');
const UserPlan = require('../models/UserPlan');
const Payment = require('../models/Payment');
const CoinTransaction = require('../models/CoinTransaction');
const { writeAudit } = require('../middleware/audit');
const { deleteCache, deleteCachePattern } = require('./redis');
const { processCapturedCreditTopUp, consumeCouponAtomic } = require('./creditTopUpProcessor');
const { flattenPlanResources, getPlanCoinBonus, addMonthsClamped } = require('./planResources');
const { roundCoins } = require('../modules/billing/billing.pricing');
const { formatCurrencyAmount, roundCurrencyAmount } = require('../config/currencies');
const { extractProviderDetails, buildUserLogPaymentFields, buildAdminAuditPaymentFields } = require('./paymentProviderDetails');
const { sendPlanInvoiceEmail } = require('./invoiceEmail');

async function processCapturedPayment(payment, captureData, sanitizedOrderId) {
  if (payment.itemType === 'credit_topup') {
    return processCapturedCreditTopUp(payment, captureData, sanitizedOrderId);
  }
  const isFree = payment.provider === 'system' && payment.amount === 0;
  const plan = await Plan.findById(payment.planId).lean();
  if (!plan) {
    await Payment.findByIdAndUpdate(payment._id, { status: 'FAILED' });
    return { success: false, error: 'Plan not found' };
  }

  let captureId = isFree ? payment.providerOrderId : null;
  if (!isFree) {
    const refUnit = captureData?.purchase_units?.[0];
    const capture = refUnit?.payments?.captures?.[0];
    const captureStatus = String(capture?.status || '').toUpperCase();
    if (!capture) {
      await Payment.findByIdAndUpdate(payment._id, { status: 'FAILED' });
      return { success: false, error: 'Missing capture details' };
    }
    if (captureStatus === 'PENDING') {
      await Payment.findByIdAndUpdate(payment._id, { status: 'PENDING', providerCaptureId: capture.id || undefined });
      return { success: false, pending: true, error: 'Payment capture is pending settlement' };
    }
    if (captureStatus !== 'COMPLETED') {
      await Payment.findByIdAndUpdate(payment._id, { status: 'FAILED', providerCaptureId: capture.id || undefined });
      return { success: false, error: 'Payment capture was not completed' };
    }

    const capturedAmount = Number(capture?.amount?.value ?? NaN);
    const capturedCurrency = String(capture?.amount?.currency_code ?? '').toUpperCase();
    const capturedPlanId = String(refUnit?.reference_id ?? '').trim();
    if (
      !Number.isFinite(capturedAmount) ||
      formatCurrencyAmount(capturedAmount, capturedCurrency) !== formatCurrencyAmount(payment.amount, payment.currency || 'USD') ||
      capturedCurrency !== (payment.currency || 'USD').toUpperCase() ||
      (capturedPlanId !== String(plan.publicId) && capturedPlanId !== String(payment.planId))
    ) {
      await Payment.findByIdAndUpdate(payment._id, { status: 'FAILED' });
      return { success: false, error: 'Payment mismatch — order rejected for security' };
    }
    captureId = capture.id || undefined;
  }

  const { userDetails, adminDetails } = isFree ? { userDetails: null, adminDetails: null } : extractProviderDetails(payment.provider, captureData);
  const claimSet = { status: 'COMPLETED', providerCaptureId: captureId };
  if (userDetails) claimSet['meta.providerDetails'] = userDetails;
  if (adminDetails) claimSet['meta.adminProviderDetails'] = adminDetails;
  if (adminDetails?.settlementAmount != null && payment.settlementAmount == null) claimSet.settlementAmount = adminDetails.settlementAmount;
  if (adminDetails?.settlementCurrency && !payment.settlementCurrency) claimSet.settlementCurrency = adminDetails.settlementCurrency;

  const session = await mongoose.startSession();
  let outcome = null;
  try {
    await session.withTransaction(async () => {
      const claimedPayment = await Payment.findOneAndUpdate(
        { _id: payment._id, status: { $in: ['CREATED', 'PENDING'] } },
        { $set: claimSet },
        { session, returnDocument: 'after' }
      );
      if (!claimedPayment) {
        const existing = await Payment.findById(payment._id).session(session).lean();
        if (existing && existing.status === 'COMPLETED') {
          const user = await User.findById(payment.userId).session(session);
          outcome = { success: true, alreadyProcessed: true, order: captureData, user };
          return;
        }
        outcome = { success: false, error: 'Payment cannot be completed from current state' };
        return;
      }

      const user = await User.findById(payment.userId).session(session);
      if (!user) {
        await Payment.findByIdAndUpdate(payment._id, { status: 'REFUND_REQUIRED' }, { session });
        outcome = { success: false, error: 'User not found — refund required' };
        return;
      }

      const now = new Date();
      const activeCondition = {
        status: 'active',
        $or: [{ isLifetime: true }, { expiresAt: null }, { expiresAt: { $gt: now } }],
      };

      if (plan.stock > 0) {
        const purchasedCount = await UserPlan.countDocuments({ planId: { $eq: plan._id }, ...activeCondition }).session(session);
        if (purchasedCount >= plan.stock) {
          await Payment.findByIdAndUpdate(payment._id, { status: 'REFUND_REQUIRED' }, { session });
          outcome = {
            success: false,
            error: isFree ? 'Plan is out of stock' : 'Plan is out of stock (payment captured, refund required)',
          };
          return;
        }
      }

      if (plan.limitPerCustomer > 0) {
        const userPurchases = await UserPlan.countDocuments({
          userId: { $eq: payment.userId },
          planId: { $eq: plan._id },
          ...activeCondition,
        }).session(session);
        if (userPurchases >= plan.limitPerCustomer) {
          await Payment.findByIdAndUpdate(payment._id, { status: 'REFUND_REQUIRED' }, { session });
          outcome = {
            success: false,
            error: isFree
              ? 'You have reached the purchase limit for this plan'
              : 'You have reached the purchase limit for this plan (payment captured, refund required)',
          };
          return;
        }
      }

      const paymentMeta = claimedPayment.meta || {};
      let couponRedeemed = false;
      if (paymentMeta.couponCode) {
        couponRedeemed = await consumeCouponAtomic(paymentMeta.couponCode, session);
        if (!couponRedeemed) {
          await Payment.findByIdAndUpdate(payment._id, { status: isFree ? 'FAILED' : 'REFUND_REQUIRED' }, { session });
          outcome = {
            success: false,
            error: isFree
              ? 'Coupon redemption limit reached'
              : 'Coupon redemption limit reached (payment captured, refund required)',
          };
          return;
        }
      }
      const billingCycle = paymentMeta.billingCycle || 'monthly';
      const isLifetime = Boolean(paymentMeta.isLifetime || billingCycle === 'lifetime');
      const monthsMap = { monthly: 1, quarterly: 3, 'semi-annual': 6, annual: 12 };
      const monthsToAdd = monthsMap[billingCycle] || 1;
      const expiresAt = isLifetime ? null : addMonthsClamped(now, monthsToAdd);
      const flatResources = flattenPlanResources(plan);

      const hasFxSnapshot = Boolean(
        claimedPayment.baseCurrency &&
        claimedPayment.baseCurrency !== claimedPayment.currency &&
        claimedPayment.exchangeRate
      );
      const rawDiscount = Number(paymentMeta.discountAmount || 0);
      const matchedDiscount = hasFxSnapshot && rawDiscount > 0
        ? roundCurrencyAmount(
            roundCurrencyAmount((Number(claimedPayment.baseAmount || 0) + rawDiscount) * Number(claimedPayment.exchangeRate), claimedPayment.currency) - Number(claimedPayment.amount || 0),
            claimedPayment.currency
          )
        : rawDiscount;
      const [sub] = await UserPlan.create(
        [
          {
            userId: payment.userId,
            planId: plan._id,
            purchaseDate: now,
            expiresAt,
            status: 'active',
            billingCycle,
            isLifetime,
            benefitsApplied: true,
            resources: flatResources,
            amount: claimedPayment.amount,
            currency: claimedPayment.currency || 'USD',
            couponCode: paymentMeta.couponCode || undefined,
            discountAmount: Math.max(0, matchedDiscount),
          },
        ],
        { session }
      );

      const changes = {};
      const coinBonus = roundCoins(getPlanCoinBonus(plan));
      let finalUser = user;
      if (coinBonus > 0) {
        const oldCoins = roundCoins(user.coins || 0);
        const updatedUser = await User.findOneAndUpdate(
          { _id: user._id },
          [{ $set: { coins: { $round: [{ $add: [{ $ifNull: ['$coins', 0] }, coinBonus] }, 6] } } }],
          { session, returnDocument: 'after', updatePipeline: true }
        );
        const newCoins = roundCoins(updatedUser.coins || 0);
        changes.coins = { old: oldCoins, new: newCoins };
        finalUser = updatedUser;
        await CoinTransaction.create(
          [
            {
              userId: user._id,
              type: 'plan_bonus',
              amount: coinBonus,
              balanceAfter: newCoins,
              description: `Plan bonus: ${plan.name}`,
              meta: { planId: plan.publicId, paymentId: claimedPayment.publicId, userPlanId: sub.publicId },
            },
          ],
          { session }
        );
      }

      await Payment.updateOne({ _id: claimedPayment._id }, { $set: { 'meta.userPlanId': sub.publicId } }, { session });

      if (claimedPayment.provider !== 'system' && /^[A-Z]{3}$/.test(String(claimedPayment.currency || ''))) {
        await User.updateOne({ _id: user._id }, { $set: { preferredCurrency: String(claimedPayment.currency).toUpperCase() } }, { session });
      }
      outcome = { success: true, order: captureData, user: finalUser, claimedPayment, changes, couponRedeemed };
    });
  } finally {
    await session.endSession();
  }

  if (!outcome?.success || outcome.alreadyProcessed) {
    return outcome;
  }

  const { user, claimedPayment, changes, couponRedeemed } = outcome;
  const paymentMeta = claimedPayment.meta || {};
  const userPubId = user.publicId;
  const paymentPubId = claimedPayment.publicId;

  await writeAudit(userPubId, 'admin.payment.purchase.completed', 'payment', paymentPubId, {
    ...buildAdminAuditPaymentFields(claimedPayment, userDetails, adminDetails),
    audience: 'admin', category: 'admin_activity', actorRole: user.role || 'user', actorUsername: user.username,
    ip: paymentMeta.ip || undefined, userAgent: paymentMeta.userAgent || undefined,
    planId: plan.publicId, planName: plan.name, billingCycle: paymentMeta.billingCycle,
    isLifetime: paymentMeta.isLifetime, orderId: sanitizedOrderId, targetUserId: userPubId, changes,
  });

  const { logUserActivity } = require('../middleware/userActivity');
  await logUserActivity(
    {
      ip: paymentMeta.ip || 'unknown',
      headers: { 'user-agent': paymentMeta.userAgent || 'unknown' },
      user: { publicId: userPubId, role: 'user', username: user.username },
      get: (h) => (h.toLowerCase() === 'user-agent' ? (paymentMeta.userAgent || 'unknown') : null),
    },
    'payment.purchase.completed',
    {
      audience: 'user',
      planName: plan.name,
      billingCycle: paymentMeta.billingCycle,
      ...buildUserLogPaymentFields(claimedPayment, userDetails),
      changes,
    },
    userPubId
  );

  const { invalidateUserCaches, invalidateUserPaymentsCaches } = require('../utils/userCacheInvalidation');
  const invalidations = [
    invalidateUserPaymentsCaches(userPubId),
    invalidateUserCaches(userPubId),
    deleteCache('admin:ledger'),
    deleteCachePattern('admin:ledger:*'),
  ];
  if (couponRedeemed) {
    invalidations.push(deleteCachePattern('admin:coupons:list:*'));
  }
  await Promise.allSettled(invalidations);

  await sendPlanInvoiceEmail(claimedPayment, plan, payment.userId);
  return { success: true, order: captureData, user };
}

module.exports = { processCapturedPayment, sendPlanInvoiceEmail };
