const mongoose = require('mongoose');
const Payment = require('../models/Payment');
const User = require('../models/User');
const Coupon = require('../models/Coupon');
const CoinTransaction = require('../models/CoinTransaction');
const { roundCoins } = require('../modules/billing/billing.pricing');
const { formatCurrencyAmount } = require('../config/currencies');
const { extractProviderDetails, buildUserLogPaymentFields, buildAdminAuditPaymentFields } = require('./paymentProviderDetails');
const { writeAudit } = require('../middleware/audit');
const { deleteCache, deleteCachePattern } = require('./redis');
const { sendTopUpInvoiceEmail } = require('./invoiceEmail');

async function consumeCouponAtomic(code, session) {
  if (!code) return false;
  const normalized = String(code).trim().toUpperCase();
  const updated = await Coupon.findOneAndUpdate(
    {
      code: normalized,
      $or: [
        { maxRedemptions: { $lte: 0 } },
        { maxRedemptions: null },
        { $expr: { $lt: ['$redeemedCount', '$maxRedemptions'] } },
      ],
    },
    { $inc: { redeemedCount: 1 } },
    { session, returnDocument: 'after' }
  );
  return Boolean(updated);
}

async function processCapturedCreditTopUp(payment, captureData, sanitizedOrderId) {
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
  const capturedRef = String(refUnit?.reference_id ?? '').trim();
  const expectedRef = String(payment.meta?.referenceId || '').trim();

  if (
    !Number.isFinite(capturedAmount) ||
    formatCurrencyAmount(capturedAmount, capturedCurrency) !== formatCurrencyAmount(payment.amount, payment.currency || 'USD') ||
    capturedCurrency !== (payment.currency || 'USD').toUpperCase() ||
    !expectedRef ||
    capturedRef !== expectedRef
  ) {
    await Payment.findByIdAndUpdate(payment._id, { status: 'FAILED' });
    return { success: false, error: 'Payment mismatch — order rejected for security' };
  }

  const creditsToCredit = roundCoins(Number(payment.meta?.creditsToCredit || 0));
  if (creditsToCredit <= 0) {
    await Payment.findByIdAndUpdate(payment._id, { status: 'REFUND_REQUIRED', providerCaptureId: capture.id || undefined });
    return { success: false, error: 'Invalid credit amount on order' };
  }

  const { userDetails, adminDetails } = extractProviderDetails(payment.provider, captureData);
  const claimSet = { status: 'COMPLETED', providerCaptureId: capture.id || undefined };
  if (userDetails) claimSet['meta.providerDetails'] = userDetails;
  if (adminDetails) claimSet['meta.adminProviderDetails'] = adminDetails;
  if (adminDetails?.settlementAmount != null && payment.settlementAmount == null) claimSet.settlementAmount = adminDetails.settlementAmount;
  if (adminDetails?.settlementCurrency && !payment.settlementCurrency) claimSet.settlementCurrency = adminDetails.settlementCurrency;

  const session = await mongoose.startSession();
  let outcome = null;
  try {
    await session.withTransaction(async () => {
      const claimed = await Payment.findOneAndUpdate(
        { _id: payment._id, status: { $in: ['CREATED', 'PENDING'] } },
        { $set: claimSet },
        { session, returnDocument: 'after' }
      );
      if (!claimed) {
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

      const couponCode = claimed.meta?.couponCode;
      let couponRedeemed = false;
      if (couponCode) {
        couponRedeemed = await consumeCouponAtomic(couponCode, session);
        if (!couponRedeemed) {
          await Payment.findByIdAndUpdate(payment._id, { status: 'REFUND_REQUIRED' }, { session });
          outcome = { success: false, error: 'Coupon redemption limit reached (payment captured, refund required)' };
          return;
        }
      }

      const oldCoins = roundCoins(user.coins || 0);
      const updatedUser = await User.findOneAndUpdate(
        { _id: user._id },
        [
          {
            $set: {
              coins: { $round: [{ $add: [{ $ifNull: ['$coins', 0] }, creditsToCredit] }, 6] },
            },
          },
        ],
        { session, returnDocument: 'after', updatePipeline: true }
      );
      const balanceAfter = roundCoins(updatedUser.coins || 0);

      await CoinTransaction.create(
        [
          {
            userId: user._id,
            type: 'credit_topup',
            amount: creditsToCredit,
            balanceAfter,
            description: `Credit top-up (${formatCurrencyAmount(claimed.amount, claimed.currency)} ${claimed.currency})`,
            meta: {
              paymentId: claimed.publicId,
              orderId: sanitizedOrderId,
              amountPaid: claimed.amount,
              currency: claimed.currency,
            },
          },
        ],
        { session }
      );

      if (claimed.provider !== 'system' && /^[A-Z]{3}$/.test(String(claimed.currency || ''))) {
        await User.updateOne({ _id: user._id }, { $set: { preferredCurrency: String(claimed.currency).toUpperCase() } }, { session });
      }
      outcome = { success: true, order: captureData, user: updatedUser, claimed, oldCoins, balanceAfter, couponCode, couponRedeemed };
    });
  } finally {
    await session.endSession();
  }

  if (!outcome?.success || outcome.alreadyProcessed) {
    return outcome;
  }

  const { user, claimed, oldCoins, balanceAfter, couponCode, couponRedeemed } = outcome;
  const { invalidateUserCaches, invalidateUserPaymentsCaches } = require('../utils/userCacheInvalidation');
  const invalidations = [
    invalidateUserPaymentsCaches(user.publicId),
    invalidateUserCaches(user.publicId),
    deleteCache('admin:ledger'),
    deleteCachePattern('admin:ledger:*'),
  ];
  if (couponCode && couponRedeemed) {
    invalidations.push(deleteCachePattern('admin:coupons:list:*'));
  }
  await Promise.allSettled(invalidations);

  await writeAudit(user.publicId, 'admin.payment.credit_topup.completed', 'payment', claimed.publicId, {
    ...buildAdminAuditPaymentFields(claimed, userDetails, adminDetails),
    audience: 'admin', category: 'admin_activity', actorRole: user.role || 'user', actorUsername: user.username,
    ip: claimed.meta?.ip || undefined, userAgent: claimed.meta?.userAgent || undefined,
    coinsAdded: creditsToCredit, orderId: sanitizedOrderId, targetUserId: user.publicId,
    changes: { coins: { old: oldCoins, new: user.coins } },
  });

  const { logUserActivity } = require('../middleware/userActivity');
  await logUserActivity(
    {
      ip: claimed.meta?.ip || 'unknown',
      headers: { 'user-agent': claimed.meta?.userAgent || 'unknown' },
      user: { publicId: user.publicId, role: 'user', username: user.username },
      get: (h) => (h.toLowerCase() === 'user-agent' ? (claimed.meta?.userAgent || 'unknown') : null),
    },
    'payment.credit_topup.completed',
    {
      audience: 'user',
      itemType: 'credit_topup',
      coinsAdded: creditsToCredit,
      ...buildUserLogPaymentFields(claimed, userDetails),
      changes: { coins: { old: oldCoins, new: user.coins } },
    },
    user.publicId
  );

  await sendTopUpInvoiceEmail(claimed, user, creditsToCredit, balanceAfter);
  return { success: true, order: captureData, user };
}

module.exports = { processCapturedCreditTopUp, consumeCouponAtomic };
