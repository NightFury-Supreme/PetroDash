const User = require('../../models/User');
const Plan = require('../../models/Plan');
const Subscription = require('../../models/Subscription');
const { getAccessToken } = require('../../lib/paypal');
const { getRazorpayConfig } = require('../../lib/razorpay');
const { getSettings } = require('../../lib/settings');
const { getBillingConfig, isHourlyMode, roundCoins } = require('../billing/billing.pricing');
const { hasActivePlanOrSubscription, countReservedPlanStock, countUserReservedPlanStock } = require('../../lib/planQuota');
const { writeAudit } = require('../../middleware/audit');
const { buildIdFilter } = require('../../utils/publicId');
const couponService = require('../coupon/coupon.service');
const { resolveCheckoutQuote } = require('../currency/currency.checkout');
const { toRazorpaySubunits } = require('../../config/currencies');
const { calcPrice, resolvePayPalRedirectUrls } = require('../../routes/paypalUtils');
const AppError = require('../../utils/AppError');
const { RECURRING_CYCLES } = require('./subscriptions.constants');
const {
  ensurePayPalPlan,
  ensureRazorpayPlan,
  createPayPalSubscriptionRemote,
  createRazorpaySubscriptionRemote,
} = require('./subscriptions.provider');
const { cancelProviderSubscription } = require('./subscriptions.remote');
const { invalidateSubscriptionCaches } = require('./subscriptions.fulfill');
const {
  listMySubscriptions,
  confirmSubscription,
  changeOwnedStatus,
} = require('./subscriptions.lifecycle');

class SubscriptionsService {
  listMySubscriptions(userId) {
    return listMySubscriptions(userId);
  }

  confirmSubscription(userId, payload, req) {
    return confirmSubscription(userId, payload, req);
  }

  changeOwnedStatus(userId, publicId, action, req) {
    return changeOwnedStatus(userId, publicId, action, req);
  }

  async createSubscription(userId, payload, req) {
    const { planId, billingCycle = 'monthly', provider = 'paypal', couponCode, currency } = payload;
    const settings = await getSettings();
    if (isHourlyMode(settings)) {
      throw AppError.forbidden('Plans are disabled in Pay-As-You-Go mode', 'ERR_FEATURE_DISABLED_IN_HOURLY_MODE');
    }
    const billingCfg = getBillingConfig(settings);
    if (!billingCfg.plans.subscriptionsEnabled) {
      throw AppError.forbidden('Recurring subscriptions are currently disabled', 'ERR_SUBSCRIPTIONS_DISABLED');
    }
    if (!RECURRING_CYCLES.has(billingCycle)) {
      throw AppError.badRequest('Invalid recurring billing cycle', 'ERR_INVALID_CYCLE');
    }

    const user = await User.findOne(buildIdFilter(userId)).select('_id publicId username email firstName lastName role').lean();
    if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

    const now = new Date();
    if (billingCfg.plans.allowPlanStacking === false && (await hasActivePlanOrSubscription(user._id, now))) {
      throw AppError.badRequest('Multiple active plans are not allowed', 'ERR_PLAN_STACKING_DISABLED');
    }

    const plan = await Plan.findOne(buildIdFilter(planId)).lean();
    if (!plan || !plan.enabled) throw AppError.badRequest('Plan is not available', 'ERR_PLAN_UNAVAILABLE');
    if (plan.availableAt && now < new Date(plan.availableAt)) throw AppError.badRequest('Plan not yet available', 'ERR_PLAN_UNAVAILABLE');
    if (plan.availableUntil && now > new Date(plan.availableUntil)) throw AppError.badRequest('Plan no longer available', 'ERR_PLAN_EXPIRED');
    if (plan.billingOptions?.lifetime) throw AppError.badRequest('Lifetime plans cannot use recurring subscriptions', 'ERR_INVALID_CYCLE');
    if (plan.billingOptions?.renewable === false) throw AppError.badRequest('This plan does not support auto-renew subscriptions', 'ERR_SUBSCRIPTION_NOT_ALLOWED');
    if (Array.isArray(plan.availableBillingCycles) && plan.availableBillingCycles.length > 0 && !plan.availableBillingCycles.includes(billingCycle)) {
      throw AppError.badRequest('Billing cycle not available for this plan', 'ERR_INVALID_CYCLE');
    }
    if (plan.stock > 0 && (await countReservedPlanStock(plan._id, now)) >= plan.stock) {
      throw AppError.badRequest('Plan is out of stock', 'ERR_OUT_OF_STOCK');
    }
    if (plan.limitPerCustomer > 0 && (await countUserReservedPlanStock(user._id, plan._id, now)) >= plan.limitPerCustomer) {
      throw AppError.badRequest('You have reached the purchase limit for this plan', 'ERR_LIMIT_REACHED');
    }

    const baseRecurringPrice = roundCoins(calcPrice(plan, billingCycle));
    if (baseRecurringPrice <= 0) {
      throw AppError.badRequest('Free plans do not require recurring subscriptions', 'ERR_INVALID_AMOUNT');
    }

    let discountAmount = 0;
    let normalizedCouponCode = null;
    if (couponCode && typeof couponCode === 'string' && couponCode.trim()) {
      const validated = await couponService.validateCoupon(couponCode, plan.publicId, billingCycle);
      normalizedCouponCode = validated.coupon.code;
      discountAmount = roundCoins(Number(validated.discountAmount || 0));
    }
    const baseFirstCycle = roundCoins(Math.max(0, baseRecurringPrice - discountAmount));
    if (baseFirstCycle === 0) {
      throw AppError.badRequest('Use one-time checkout to claim a 100% discounted plan', 'ERR_SUBSCRIPTION_FREE_FIRST_CYCLE');
    }
    if (provider === 'razorpay' && discountAmount > 0) {
      throw AppError.badRequest('First-cycle coupons are supported with PayPal subscriptions or one-time checkout', 'ERR_SUBSCRIPTION_COUPON_UNSUPPORTED');
    }

    const { quote: recurringQuote } = resolveCheckoutQuote({
      baseAmount: baseRecurringPrice,
      requestedCurrency: currency,
      provider,
      settings,
    });
    let firstCycleAmount = null;
    if (discountAmount > 0 && provider === 'paypal') {
      const { quote: firstQuote } = resolveCheckoutQuote({
        baseAmount: baseFirstCycle,
        requestedCurrency: recurringQuote.chargedCurrency,
        provider,
        settings,
      });
      if (firstQuote.chargedAmount <= 0) {
        throw AppError.badRequest('Use one-time checkout to claim a 100% discounted plan', 'ERR_SUBSCRIPTION_FREE_FIRST_CYCLE');
      }
      if (firstQuote.chargedAmount < recurringQuote.chargedAmount) {
        firstCycleAmount = firstQuote.chargedAmount;
      }
    }

    const userSnapshot = {
      publicId: user.publicId,
      username: user.username,
      email: user.email || '',
      firstName: user.firstName || '',
      lastName: user.lastName || '',
    };

    let providerPlanId = '';
    let providerSubscriptionId = '';
    let approvalUrl = null;
    let razorpayKeyId = null;

    if (provider === 'paypal') {
      const paypalCtx = await getAccessToken({ requireEnabled: true });
      providerPlanId = await ensurePayPalPlan({
        plan,
        billingCycle,
        recurringAmount: recurringQuote.chargedAmount,
        firstCycleAmount,
        currency: recurringQuote.chargedCurrency,
        paypalCtx,
      });
      const { returnUrl, cancelUrl } = resolvePayPalRedirectUrls(
        paypalCtx.settings,
        '/plan/success?subscription=1&provider=paypal',
        '/plan/cancel?subscription=1&provider=paypal'
      );
      const remote = await createPayPalSubscriptionRemote({
        providerPlanId,
        brandName: paypalCtx.settings?.siteName || 'PteroDash',
        returnUrl,
        cancelUrl,
        customId: user.publicId,
        paypalCtx,
      });
      providerSubscriptionId = String(remote?.id || '').trim();
      approvalUrl = Array.isArray(remote?.links) ? remote.links.find((l) => l.rel === 'approve')?.href || null : null;
      if (!providerSubscriptionId || !approvalUrl) {
        throw AppError.badRequest('PayPal did not return a valid subscription approval link', 'ERR_PAYPAL_GATEWAY');
      }
    } else {
      const rzpCfg = await getRazorpayConfig({ requireEnabled: true });
      const subunits = toRazorpaySubunits(recurringQuote.chargedAmount, recurringQuote.chargedCurrency);
      if (subunits < 100) {
        throw AppError.badRequest('Subscription amount is below the Razorpay minimum', 'ERR_RAZORPAY_MIN_AMOUNT');
      }
      providerPlanId = await ensureRazorpayPlan({
        plan,
        billingCycle,
        recurringAmount: recurringQuote.chargedAmount,
        currency: recurringQuote.chargedCurrency,
        rzpCfg,
      });
      const remote = await createRazorpaySubscriptionRemote({
        providerPlanId,
        billingCycle,
        notes: {
          userId: user.publicId,
          planId: plan.publicId,
          billingCycle,
          baseCurrency: recurringQuote.baseCurrency,
          baseAmount: String(recurringQuote.baseAmount),
        },
        rzpCfg,
      });
      providerSubscriptionId = String(remote?.id || '').trim();
      if (!providerSubscriptionId) {
        throw AppError.badRequest('Razorpay did not return a valid subscription ID', 'ERR_RAZORPAY_GATEWAY');
      }
      razorpayKeyId = rzpCfg.keyId;
    }

    let sub;
    try {
      sub = await Subscription.create({
        userId: user._id,
        planId: plan._id,
        provider,
        providerSubscriptionId,
        providerPlanId,
        ...(provider === 'paypal' ? { paypalSubscriptionId: providerSubscriptionId } : {}),
        billingCycle,
        status: 'incomplete',
        amount: recurringQuote.chargedAmount,
        currency: recurringQuote.chargedCurrency,
        firstCycleAmount,
        couponCode: normalizedCouponCode,
        discountAmount,
        baseAmount: recurringQuote.baseAmount,
        baseCurrency: recurringQuote.baseCurrency,
        exchangeRate: recurringQuote.effectiveRate ?? recurringQuote.exchangeRate,
        rateTimestamp: recurringQuote.rateUpdatedAt ? new Date(recurringQuote.rateUpdatedAt) : now,
        markupPercent: recurringQuote.markupPercent || 0,
        roundingMode: recurringQuote.roundingMode || 'standard',
        rateSource: recurringQuote.rateSource || '',
        currentPeriodStart: now,
        meta: {
          ip: req.ip,
          userAgent: req.get('User-Agent'),
          userSnapshot,
        },
      });
    } catch (createErr) {
      await cancelProviderSubscription(provider, providerSubscriptionId, { atPeriodEnd: false }).catch((cancelErr) => {
        process.stderr.write(`[Subscriptions] Orphaned ${provider} subscription ${providerSubscriptionId} cleanup failed: ${cancelErr?.message || cancelErr}\n`);
      });
      throw createErr;
    }

    await writeAudit(req, 'subscription.create', 'subscription', sub.publicId, {
      audience: 'both',
      category: 'billing_event',
      targetUserId: user.publicId,
      subscriptionId: sub.publicId,
      provider,
      providerSubscriptionId,
      planId: plan.publicId,
      planName: plan.name,
      billingCycle,
      amount: recurringQuote.chargedAmount,
      currency: recurringQuote.chargedCurrency,
      baseAmount: recurringQuote.baseAmount,
      baseCurrency: recurringQuote.baseCurrency,
      exchangeRate: recurringQuote.effectiveRate ?? recurringQuote.exchangeRate,
      couponCode: normalizedCouponCode || undefined,
      discountAmount: discountAmount > 0 ? discountAmount : undefined,
    });
    await invalidateSubscriptionCaches(user.publicId);

    return {
      id: sub.publicId,
      subscriptionId: providerSubscriptionId,
      provider,
      status: sub.status,
      approvalUrl,
      keyId: razorpayKeyId,
      currency: recurringQuote.chargedCurrency,
      amount: recurringQuote.chargedAmount,
      name: settings?.siteName || 'PteroDash',
    };
  }
}

module.exports = new SubscriptionsService();
