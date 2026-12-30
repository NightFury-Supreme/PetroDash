const mongoose = require('mongoose');
const Plan = require('../../models/Plan');
const User = require('../../models/User');
const UserPlan = require('../../models/UserPlan');
const Payment = require('../../models/Payment');
const Subscription = require('../../models/Subscription');
const CoinTransaction = require('../../models/CoinTransaction');
const { withLock } = require('../../utils/lock');
const { flattenPlanResources, getPlanCoinBonus, addMonthsClamped } = require('../../lib/planResources');
const { consumeCouponAtomic } = require('../../lib/creditTopUpProcessor');
const { sendPlanInvoiceEmail } = require('../../lib/invoiceEmail');
const { extractProviderDetails } = require('../../lib/paymentProviderDetails');
const { roundCoins } = require('../billing/billing.pricing');
const { formatCurrencyAmount, roundCurrencyAmount } = require('../../config/currencies');
const { CYCLE_MONTHS } = require('./subscriptions.constants');
const { invalidateSubscriptionCaches, writeSubscriptionChargeAudits, applySubscriptionStatusEvent } = require('./subscriptions.events');

async function fulfillSubscriptionCharge({
  subscriptionId,
  provider,
  chargeId,
  amount,
  currency,
  periodStart = null,
  periodEnd = null,
  rawCaptureData = null,
  settlementAmount = null,
  settlementCurrency = null,
}) {
  const cleanChargeId = String(chargeId || '').trim();
  if (!cleanChargeId) {
    return { success: false, error: 'Missing subscription charge ID' };
  }
  const syntheticOrderId = `sub:${provider}:${cleanChargeId}`;

  return withLock(`subscription:charge:${provider}:${cleanChargeId}`, 15000, async () => {
    const existingPayment = await Payment.findOne({ providerOrderId: syntheticOrderId }).lean();
    if (existingPayment) {
      return { success: true, alreadyProcessed: true, paymentId: existingPayment.publicId };
    }

    const sub = await Subscription.findById(subscriptionId);
    if (!sub) return { success: false, error: 'Subscription not found' };

    const plan = await Plan.findById(sub.planId).lean();
    if (!plan) return { success: false, error: 'Linked plan not found' };

    const expectedCurrency = String(sub.currency || 'USD').toUpperCase();
    const chargedCurrency = String(currency || expectedCurrency).toUpperCase();
    const expectedAmount = sub.cycleCount === 0 && sub.firstCycleAmount !== null && sub.firstCycleAmount !== undefined
      ? Number(sub.firstCycleAmount)
      : Number(sub.amount);
    const chargedAmount = Number(amount);

    if (
      !Number.isFinite(chargedAmount) ||
      chargedCurrency !== expectedCurrency ||
      formatCurrencyAmount(chargedAmount, chargedCurrency) !== formatCurrencyAmount(expectedAmount, expectedCurrency)
    ) {
      process.stderr.write(`[Subscriptions] Charge mismatch for ${sub.publicId}: expected ${expectedAmount} ${expectedCurrency}, got ${chargedAmount} ${chargedCurrency}\n`);
      return { success: false, error: 'Subscription charge amount or currency mismatch' };
    }

    const { userDetails, adminDetails } = rawCaptureData
      ? extractProviderDetails(provider, rawCaptureData)
      : { userDetails: null, adminDetails: null };

    const session = await mongoose.startSession();
    let outcome = null;
    try {
      await session.withTransaction(async () => {
        const freshSub = await Subscription.findById(sub._id).session(session);
        if (!freshSub) {
          outcome = { success: false, error: 'Subscription missing in transaction' };
          return;
        }
        const dup = await Payment.findOne({ providerOrderId: syntheticOrderId }).session(session).lean();
        if (dup) {
          outcome = { success: true, alreadyProcessed: true, paymentId: dup.publicId };
          return;
        }

        const user = await User.findById(freshSub.userId).session(session);
        if (!user) {
          outcome = { success: false, error: 'User not found' };
          return;
        }

        if (freshSub.cycleCount === 0 && freshSub.couponCode) {
          const couponRedeemed = await consumeCouponAtomic(freshSub.couponCode, session);
          if (!couponRedeemed) {
            outcome = { success: false, error: 'Coupon redemption limit reached' };
            return;
          }
        }

        const now = new Date();
        const months = CYCLE_MONTHS[freshSub.billingCycle] || 1;
        const cycleNumber = freshSub.cycleCount + 1;
        const isFirstCycle = freshSub.cycleCount === 0;
        const start = periodStart && Number.isFinite(new Date(periodStart).getTime()) ? new Date(periodStart) : now;
        let end = periodEnd && Number.isFinite(new Date(periodEnd).getTime()) ? new Date(periodEnd) : null;

        let userPlan = freshSub.userPlanId
          ? await UserPlan.findById(freshSub.userPlanId).session(session)
          : null;

        if (!end || end.getTime() <= start.getTime()) {
          const baseEnd = userPlan?.expiresAt && new Date(userPlan.expiresAt).getTime() > now.getTime()
            ? new Date(userPlan.expiresAt)
            : start;
          end = addMonthsClamped(baseEnd, months);
        }

        const [createdPayment] = await Payment.create(
          [
            {
              provider,
              providerOrderId: syntheticOrderId,
              providerCaptureId: cleanChargeId,
              userId: user._id,
              itemType: 'plan',
              planId: plan._id,
              amount: chargedAmount,
              currency: chargedCurrency,
              baseAmount: freshSub.baseAmount ?? chargedAmount,
              baseCurrency: freshSub.baseCurrency || chargedCurrency,
              exchangeRate: freshSub.exchangeRate ?? 1,
              rateTimestamp: freshSub.rateTimestamp || now,
              settlementAmount: adminDetails?.settlementAmount ?? settlementAmount ?? null,
              settlementCurrency: adminDetails?.settlementCurrency || settlementCurrency || null,
              status: 'COMPLETED',
              meta: {
                subscriptionId: freshSub.publicId,
                providerSubscriptionId: freshSub.providerSubscriptionId,
                isSubscription: true,
                cycleNumber,
                billingCycle: freshSub.billingCycle,
                isLifetime: false,
                couponCode: isFirstCycle ? freshSub.couponCode : null,
                discountAmount: isFirstCycle ? Number(freshSub.discountAmount || 0) : 0,
                rateSource: freshSub.rateSource || '',
                markupPercent: freshSub.markupPercent || 0,
                roundingMode: freshSub.roundingMode || 'standard',
                userSnapshot: freshSub.meta?.userSnapshot || null,
                ...(userDetails ? { providerDetails: userDetails } : {}),
                ...(adminDetails ? { adminProviderDetails: adminDetails } : {}),
              },
            },
          ],
          { session }
        );

        const flatResources = flattenPlanResources(plan);
        const subHasFx = Boolean(
          freshSub.baseCurrency &&
          freshSub.baseCurrency !== chargedCurrency &&
          freshSub.exchangeRate
        );
        const rawSubDiscount = isFirstCycle ? Number(freshSub.discountAmount || 0) : 0;
        const matchedSubDiscount = subHasFx && rawSubDiscount > 0
          ? Math.max(
              0,
              roundCurrencyAmount(
                roundCurrencyAmount((Number(freshSub.baseAmount || 0) + rawSubDiscount) * Number(freshSub.exchangeRate), chargedCurrency) - chargedAmount,
                chargedCurrency
              )
            )
          : rawSubDiscount;
        if (!userPlan) {
          const [newUp] = await UserPlan.create(
            [
              {
                userId: user._id,
                planId: plan._id,
                purchaseDate: now,
                expiresAt: end,
                status: 'active',
                billingCycle: freshSub.billingCycle,
                isRenewable: true,
                isLifetime: false,
                benefitsApplied: true,
                resources: flatResources,
                amount: chargedAmount,
                currency: chargedCurrency,
                couponCode: isFirstCycle ? (freshSub.couponCode || undefined) : undefined,
                discountAmount: matchedSubDiscount,
              },
            ],
            { session }
          );
          userPlan = newUp;
          await Plan.updateOne({ _id: plan._id }, { $inc: { totalPurchases: 1, currentUsers: 1 } }, { session });
        } else {
          userPlan.status = 'active';
          userPlan.expiresAt = end;
          userPlan.amount = chargedAmount;
          userPlan.currency = chargedCurrency;
          userPlan.resources = flatResources;
          await userPlan.save({ session });
          await Plan.updateOne({ _id: plan._id }, { $inc: { totalPurchases: 1 } }, { session });
        }

        const changes = {};
        const coinBonus = roundCoins(getPlanCoinBonus(plan));
        if (coinBonus > 0) {
          const oldCoins = roundCoins(user.coins || 0);
          const updatedUser = await User.findOneAndUpdate(
            { _id: user._id },
            [{ $set: { coins: { $round: [{ $add: [{ $ifNull: ['$coins', 0] }, coinBonus] }, 6] } } }],
            { session, returnDocument: 'after', updatePipeline: true }
          );
          const newCoins = roundCoins(updatedUser.coins || 0);
          changes.coins = { old: oldCoins, new: newCoins };
          await CoinTransaction.create(
            [
              {
                userId: user._id,
                type: 'plan_bonus',
                amount: coinBonus,
                balanceAfter: newCoins,
                description: `Subscription cycle ${cycleNumber} bonus: ${plan.name}`,
                meta: { planId: plan.publicId, paymentId: createdPayment.publicId, subscriptionId: freshSub.publicId },
              },
            ],
            { session }
          );
        }

        await Payment.updateOne({ _id: createdPayment._id }, { $set: { 'meta.userPlanId': userPlan.publicId } }, { session });

        if (/^[A-Z]{3}$/.test(chargedCurrency)) {
          await User.updateOne({ _id: user._id }, { $set: { preferredCurrency: chargedCurrency } }, { session });
        }

        freshSub.userPlanId = userPlan._id;
        freshSub.status = 'active';
        freshSub.currentPeriodStart = start;
        freshSub.currentPeriodEnd = end;
        freshSub.cycleCount = cycleNumber;
        freshSub.lastPaymentId = createdPayment._id;
        freshSub.lastPaymentPublicId = createdPayment.publicId;
        await freshSub.save({ session });

        outcome = { success: true, user, createdPayment, freshSub, cycleNumber, changes };
      });
    } finally {
      await session.endSession();
    }

    if (!outcome?.success || outcome.alreadyProcessed) return outcome;

    const { user, createdPayment, freshSub, cycleNumber, changes } = outcome;
    await writeSubscriptionChargeAudits({ user, plan, createdPayment, freshSub, cycleNumber, userDetails, adminDetails, changes });
    await invalidateSubscriptionCaches(user.publicId);
    await sendPlanInvoiceEmail(createdPayment, plan, user._id, {
      isSubscription: true,
      cycleNumber,
      subscriptionId: freshSub.publicId,
      nextBillingAt: freshSub.currentPeriodEnd,
    });

    return { success: true, paymentId: createdPayment.publicId, subscriptionId: freshSub.publicId, cycleNumber };
  });
}

module.exports = {
  invalidateSubscriptionCaches,
  fulfillSubscriptionCharge,
  applySubscriptionStatusEvent,
};
