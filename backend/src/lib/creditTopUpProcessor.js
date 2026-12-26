const mongoose = require('mongoose');
const Payment = require('../models/Payment');
const User = require('../models/User');
const Coupon = require('../models/Coupon');
const CoinTransaction = require('../models/CoinTransaction');
const { roundCoins } = require('../modules/billing/billing.pricing');
const { writeAudit } = require('../middleware/audit');
const { deleteCache, deleteCachePattern } = require('./redis');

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
    Number(capturedAmount.toFixed(2)) !== Number(Number(payment.amount).toFixed(2)) ||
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

  const session = await mongoose.startSession();
  let outcome = null;
  try {
    await session.withTransaction(async () => {
      const claimed = await Payment.findOneAndUpdate(
        { _id: payment._id, status: { $in: ['CREATED', 'PENDING'] } },
        { $set: { status: 'COMPLETED', providerCaptureId: capture.id || undefined } },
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
        { session, returnDocument: 'after' }
      );
      const balanceAfter = roundCoins(updatedUser.coins || 0);

      await CoinTransaction.create(
        [
          {
            userId: user._id,
            type: 'credit_topup',
            amount: creditsToCredit,
            balanceAfter,
            description: `Credit top-up (${claimed.amount.toFixed(2)} ${claimed.currency})`,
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

      const couponCode = claimed.meta?.couponCode;
      let couponRedeemed = false;
      if (couponCode) {
        couponRedeemed = await consumeCouponAtomic(couponCode, session);
      }

      outcome = { success: true, order: captureData, user: updatedUser, claimed, oldCoins, couponCode, couponRedeemed };
    });
  } finally {
    await session.endSession();
  }

  if (!outcome?.success || outcome.alreadyProcessed) {
    return outcome;
  }

  const { user, claimed, oldCoins, couponCode, couponRedeemed } = outcome;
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

  await writeAudit(user.publicId, 'payment.credit_topup.completed', 'payment', claimed.publicId, {
    coinsAdded: creditsToCredit,
    amount: claimed.amount,
    currency: claimed.currency,
    orderId: sanitizedOrderId,
    couponCode: couponCode || undefined,
    discountAmount: claimed.meta?.discountAmount || undefined,
    userId: user.publicId,
    changes: { coins: { old: oldCoins, new: user.coins } },
  });

  return { success: true, order: captureData, user };
}

module.exports = { processCapturedCreditTopUp, consumeCouponAtomic };
