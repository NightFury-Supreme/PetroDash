const mongoose = require('mongoose');
const Plan = require('../models/Plan');
const User = require('../models/User');
const UserPlan = require('../models/UserPlan');
const Payment = require('../models/Payment');
const CoinTransaction = require('../models/CoinTransaction');
const { writeAudit } = require('../middleware/audit');
const { sendMailTemplate } = require('./mail');
const { deleteCache, deleteCachePattern } = require('./redis');
const { processCapturedCreditTopUp, consumeCouponAtomic } = require('./creditTopUpProcessor');
const { flattenPlanResources, getPlanCoinBonus, addMonthsClamped } = require('./planResources');
const { roundCoins } = require('../modules/billing/billing.pricing');

async function sendPlanInvoiceEmail(claimedPayment, plan, userId) {
  try {
    const freshUser = await User.findById(userId).lean();
    if (!freshUser?.email) return;
    const { getSettings } = require('./settings');
    const settings = await getSettings();
    const { generateInvoicePdfBuffer } = require('./invoicePdf');
    const frontendHost = process.env.FRONTEND_URL || '';
    const pdfBuffer = await generateInvoicePdfBuffer(claimedPayment, plan, freshUser, settings, frontendHost, 'https');
    const paymentPubId = claimedPayment.publicId;
    const currency = claimedPayment.currency || 'USD';
    const formatter = new Intl.NumberFormat(settings?.payments?.paypal?.currencyLocale || 'en-US', { style: 'currency', currency });
    const prefix = settings?.payments?.paypal?.invoicePrefix || 'INV-';
    let frontendUrl = process.env.FRONTEND_URL || process.env.BACKEND_URL || '';
    if (frontendUrl && !frontendUrl.startsWith('http')) frontendUrl = `https://${frontendUrl}`;

    await sendMailTemplate({
      to: freshUser.email,
      templateKey: 'planPurchased',
      attachments: [{ filename: `invoice-${paymentPubId}.pdf`, content: pdfBuffer, contentType: 'application/pdf' }],
      data: {
        username: freshUser.username,
        planName: plan.name,
        planDescription: plan.description || '',
        amount: formatter.format(claimedPayment.amount || 0),
        interval: claimedPayment.meta?.billingCycle
          ? String(claimedPayment.meta.billingCycle).charAt(0).toUpperCase() + String(claimedPayment.meta.billingCycle).slice(1)
          : (plan.interval || 'One-time'),
        invoiceId: `${prefix}${String(paymentPubId).slice(-8).toUpperCase()}`,
        transactionId: claimedPayment.providerCaptureId || claimedPayment.providerOrderId || 'N/A',
        paymentMethod: String(claimedPayment.provider || '').charAt(0).toUpperCase() + String(claimedPayment.provider || '').slice(1),
        cpu: plan.productContent?.recurrentResources?.cpuPercent || 0,
        ram: plan.productContent?.recurrentResources?.memoryMb || 0,
        disk: plan.productContent?.recurrentResources?.diskMb || 0,
        databases: plan.productContent?.databases || 0,
        servers: plan.productContent?.serverLimit || 0,
        backups: plan.productContent?.backups || 0,
        frontendUrl,
      },
    });
  } catch (mailErr) {
    process.stderr.write(`[Payment] invoice email failed for ${claimedPayment.publicId}: ${mailErr.message}\n`);
  }
}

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
      Number(capturedAmount.toFixed(2)) !== Number(Number(payment.amount).toFixed(2)) ||
      capturedCurrency !== (payment.currency || 'USD').toUpperCase() ||
      (capturedPlanId !== String(plan.publicId) && capturedPlanId !== String(payment.planId))
    ) {
      await Payment.findByIdAndUpdate(payment._id, { status: 'FAILED' });
      return { success: false, error: 'Payment mismatch — order rejected for security' };
    }
    captureId = capture.id || undefined;
  }

  const session = await mongoose.startSession();
  let outcome = null;
  try {
    await session.withTransaction(async () => {
      const claimedPayment = await Payment.findOneAndUpdate(
        { _id: payment._id, status: { $in: ['CREATED', 'PENDING'] } },
        { $set: { status: 'COMPLETED', providerCaptureId: captureId } },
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
      const billingCycle = paymentMeta.billingCycle || 'monthly';
      const isLifetime = Boolean(paymentMeta.isLifetime || billingCycle === 'lifetime');
      const monthsMap = { monthly: 1, quarterly: 3, 'semi-annual': 6, annual: 12 };
      const monthsToAdd = monthsMap[billingCycle] || 1;
      const expiresAt = isLifetime ? null : addMonthsClamped(now, monthsToAdd);
      const flatResources = flattenPlanResources(plan);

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
            couponCode: paymentMeta.couponCode || undefined,
            discountAmount: Number(paymentMeta.discountAmount || 0),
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
          { session, returnDocument: 'after' }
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

      let couponRedeemed = false;
      if (paymentMeta.couponCode) {
        couponRedeemed = await consumeCouponAtomic(paymentMeta.couponCode, session);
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

  await writeAudit(userPubId, 'payment.purchase.completed', 'payment', paymentPubId, {
    provider: claimedPayment.provider,
    planId: plan.publicId,
    planName: plan.name,
    amount: claimedPayment.amount,
    currency: claimedPayment.currency,
    billingCycle: paymentMeta.billingCycle,
    isLifetime: paymentMeta.isLifetime,
    orderId: sanitizedOrderId,
    userId: userPubId,
    changes,
  });

  const { logUserActivity } = require('../middleware/userActivity');
  await logUserActivity(
    {
      ip: paymentMeta.ip || 'unknown',
      headers: { 'user-agent': paymentMeta.userAgent || 'unknown' },
      get: (h) => (h.toLowerCase() === 'user-agent' ? (paymentMeta.userAgent || 'unknown') : null),
    },
    'payment.purchase.completed',
    { planName: plan.name, amount: `${claimedPayment.amount} ${claimedPayment.currency || 'USD'}`, changes },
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

module.exports = { processCapturedPayment };
