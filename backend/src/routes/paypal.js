const express = require('express');
const axios = require('axios');
const { createRateLimiter } = require('../middleware/rateLimit');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { writeAudit } = require('../middleware/audit');
const { logUserActivity } = require('../middleware/userActivity');
const User = require('../models/User');
const Plan = require('../models/Plan');
const UserPlan = require('../models/UserPlan');
const Payment = require('../models/Payment');
const { getAccessToken } = require('../lib/paypal');
const { withLock } = require('../utils/lock');
const AppError = require('../utils/AppError');
const { isValidEntityId, buildIdFilter } = require('../utils/publicId');
const { extractUserId } = require('../utils/controllerHelpers');
const couponService = require('../modules/coupon/coupon.service');
const { roundCoins } = require('../modules/billing/billing.pricing');
const { activePlanFilter } = require('../modules/billing/billing.renewal');
const { PAYPAL_SUPPORTED_CURRENCIES, isPayPalSupported, formatCurrencyAmount } = require('../config/currencies');
const { calcPrice, handleFreePlanOrder, assertPlanCheckoutAllowed, resolvePayPalRedirectUrls } = require('./paypalUtils');
const { handleCreateCreditTopUpOrder } = require('./paypalTopUp');

const router = express.Router();
const PAYPAL_HTTP_TIMEOUT_MS = 15000;

router.get('/test', requireAdmin, async (_req, res, next) => {
  try {
    await getAccessToken();
    res.json({ ok: true });
  } catch (err) {
    process.stderr.write(`[PayPal] Config test failed: ${err?.message || err}\n`);
    next(AppError.badRequest('Failed to authenticate with PayPal', 'ERR_PAYPAL_CONFIG', { needsConfiguration: true }));
  }
});

router.post('/create-order', requireAuth, createRateLimiter(10, 60 * 1000), async (req, res, next) => {
  try {
    const userId = extractUserId(req);
    if (!userId) throw AppError.unauthorized();

    const userDoc = await User.findOne(buildIdFilter(userId)).select('_id publicId username email firstName lastName').lean();
    if (!userDoc) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

    const { planId, topUpAmount, billingCycle = 'monthly', couponCode } = req.body || {};
    if (topUpAmount !== undefined) return await handleCreateCreditTopUpOrder(req, res, { userDoc, topUpAmount, couponCode });
    if (!planId) throw AppError.badRequest('planId is required', 'ERR_REQUIRED_FIELD');
    if (!isValidEntityId(planId, 'plan')) throw AppError.badRequest('Invalid plan ID format', 'ERR_INVALID_ID');

    await assertPlanCheckoutAllowed(userDoc._id);

    const validCycles = ['monthly', 'quarterly', 'semi-annual', 'annual', 'lifetime'];
    if (!validCycles.includes(billingCycle)) throw AppError.badRequest('Invalid billing cycle', 'ERR_INVALID_CYCLE');

    const plan = await Plan.findOne(buildIdFilter(planId)).lean();
    if (!plan) throw AppError.notFound('Plan not found', 'ERR_PLAN_NOT_FOUND');
    if (!plan.enabled) throw AppError.badRequest('Plan is not available', 'ERR_PLAN_UNAVAILABLE');

    const now = new Date();
    if (plan.availableAt && now < new Date(plan.availableAt)) throw AppError.badRequest('Plan not yet available', 'ERR_PLAN_UNAVAILABLE');
    if (plan.availableUntil && now > new Date(plan.availableUntil)) throw AppError.badRequest('Plan no longer available', 'ERR_PLAN_EXPIRED');

    const activeCond = activePlanFilter(now);
    if (plan.stock > 0) {
      const purchasedCount = await UserPlan.countDocuments({ planId: plan._id, ...activeCond });
      if (purchasedCount >= plan.stock) throw AppError.badRequest('Plan is out of stock', 'ERR_OUT_OF_STOCK');
    }
    if (plan.limitPerCustomer > 0) {
      const userPurchases = await UserPlan.countDocuments({ userId: userDoc._id, planId: plan._id, ...activeCond });
      if (userPurchases >= plan.limitPerCustomer) throw AppError.badRequest('You have reached the purchase limit for this plan', 'ERR_LIMIT_REACHED');
    }

    if (plan.billingOptions?.lifetime) {
      if (billingCycle !== 'lifetime') throw AppError.badRequest('Lifetime plans use lifetime billing cycle', 'ERR_INVALID_CYCLE');
    } else if (plan.availableBillingCycles && !plan.availableBillingCycles.includes(billingCycle)) {
      throw AppError.badRequest('Billing cycle not available for this plan', 'ERR_INVALID_CYCLE');
    }

    const basePrice = roundCoins(calcPrice(plan, billingCycle));
    let discountAmount = 0;
    let normalizedCouponCode = null;
    if (couponCode && typeof couponCode === 'string' && couponCode.trim()) {
      const validated = await couponService.validateCoupon(couponCode, plan.publicId, billingCycle);
      const couponType = validated?.coupon?.type;
      const couponValue = Number(validated?.coupon?.value);
      if (!Number.isFinite(couponValue) || couponValue < 0 || (couponType !== 'percentage' && couponType !== 'fixed')) {
        throw AppError.badRequest('Invalid coupon configuration', 'ERR_INVALID_COUPON');
      }
      normalizedCouponCode = validated.coupon.code;
      discountAmount = roundCoins(Number(validated.discountAmount || 0));
    }
    const finalPrice = roundCoins(Math.max(0, basePrice - discountAmount));

    const { token, baseUrl, paypal, settings } = await getAccessToken({ requireEnabled: true });
    const siteCurrency = (settings?.localization?.currency || 'USD').toUpperCase();
    if (!isPayPalSupported(siteCurrency)) {
      throw AppError.badRequest(`Currency "${siteCurrency}" is not supported by PayPal`, 'ERR_UNSUPPORTED_CURRENCY', {
        supportedCurrencies: [...PAYPAL_SUPPORTED_CURRENCIES],
      });
    }

    const userSnapshot = {
      publicId: userDoc.publicId || req.user?.publicId || '',
      username: userDoc.username || req.user?.username || '',
      email: userDoc.email || '',
      firstName: userDoc.firstName || '',
      lastName: userDoc.lastName || '',
    };

    if (finalPrice === 0) {
      return await handleFreePlanOrder(req, res, {
        plan,
        billingCycle,
        couponCode: normalizedCouponCode,
        discountAmount,
        userId: userDoc._id,
        siteCurrency,
        userSnapshot,
      });
    }

    const { returnUrl, cancelUrl } = resolvePayPalRedirectUrls(settings, '/plan/success', '/plan/cancel');
    const amountStr = formatCurrencyAmount(finalPrice, siteCurrency);
    const orderBody = {
      intent: 'CAPTURE',
      purchase_units: [{
        reference_id: String(plan.publicId),
        amount: { currency_code: siteCurrency, value: amountStr },
        description: `${plan.name} — ${billingCycle}`.slice(0, 127),
      }],
      application_context: {
        brand_name: (paypal.businessName || 'PteroDash').slice(0, 127),
        user_action: 'PAY_NOW',
        return_url: returnUrl,
        cancel_url: cancelUrl,
      },
    };

    let order;
    try {
      const r = await axios.post(`${baseUrl}/v2/checkout/orders`, orderBody, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        timeout: PAYPAL_HTTP_TIMEOUT_MS,
      });
      order = r.data;
    } catch (paypalErr) {
      process.stderr.write(`[PayPal] Create order failed: ${paypalErr?.message || paypalErr}\n`);
      throw AppError.badRequest('PayPal payment initiation failed', 'ERR_PAYPAL_GATEWAY');
    }

    await Payment.create({
      provider: 'paypal',
      providerOrderId: order.id,
      userId: userDoc._id,
      planId: plan._id,
      amount: Number(amountStr),
      currency: siteCurrency,
      status: 'CREATED',
      meta: {
        billingCycle,
        couponCode: normalizedCouponCode,
        discountAmount,
        isLifetime: billingCycle === 'lifetime' || Boolean(plan.billingOptions?.lifetime),
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        userSnapshot,
      },
    });

    await logUserActivity(req, 'shop.payment.create', { orderId: order.id, planId: plan.publicId, billingCycle, price: Number(amountStr) });
    await writeAudit(req, 'shop.payment.create', 'payment', order.id, { planId: plan.publicId, billingCycle, price: Number(amountStr) });
    return res.json(order);
  } catch (e) {
    next(e instanceof AppError ? e : AppError.internal('Failed to create PayPal order', 'ERR_PAYPAL_ORDER_CREATION'));
  }
});

router.post('/cancel-order', requireAuth, createRateLimiter(20, 60 * 1000), async (req, res, next) => {
  try {
    const userId = extractUserId(req);
    if (!userId) throw AppError.unauthorized();

    const userDoc = await User.findOne(buildIdFilter(userId)).select('_id').lean();
    if (!userDoc) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

    const { orderId } = req.body || {};
    if (!orderId) throw AppError.badRequest('orderId is required', 'ERR_REQUIRED_FIELD');

    const sanitizedOrderId = String(orderId).trim();
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(sanitizedOrderId)) {
      throw AppError.badRequest('Invalid orderId format', 'ERR_INVALID_ORDER_ID');
    }

    await withLock(`paypal:order:${sanitizedOrderId}`, 5000, async () => {
      await Payment.updateOne(
        { provider: 'paypal', providerOrderId: sanitizedOrderId, userId: userDoc._id, status: 'CREATED' },
        { $set: { status: 'VOIDED' } }
      );
    });

    await logUserActivity(req, 'shop.payment.cancel', { orderId: sanitizedOrderId });
    await writeAudit(req, 'shop.payment.cancel', 'payment', sanitizedOrderId, {});
    return res.json({ success: true });
  } catch (e) {
    next(e instanceof AppError ? e : AppError.internal('Failed to cancel order', 'ERR_PAYPAL_ORDER_CANCELLATION'));
  }
});

router.post('/capture-order', requireAuth, createRateLimiter(10, 60 * 1000), async (req, res, next) => {
  try {
    const userId = extractUserId(req);
    if (!userId) throw AppError.unauthorized();

    const userDoc = await User.findOne(buildIdFilter(userId)).select('_id').lean();
    if (!userDoc) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

    const { orderId } = req.body || {};
    if (!orderId) throw AppError.badRequest('orderId is required', 'ERR_REQUIRED_FIELD');

    const sanitizedOrderId = String(orderId).trim();
    if (!/^[A-Z0-9]{17,20}$/.test(sanitizedOrderId)) {
      throw AppError.badRequest('Invalid order ID format', 'ERR_INVALID_ID');
    }

    const payload = await withLock(`paypal:order:${sanitizedOrderId}`, 15000, async () => {
      const payment = await Payment.findOne({ provider: 'paypal', providerOrderId: sanitizedOrderId });
      if (!payment) throw AppError.badRequest('Unknown order — not created through this system', 'ERR_ORDER_UNKNOWN');
      if (String(payment.userId) !== String(userDoc._id)) throw AppError.forbidden('Forbidden', 'ERR_FORBIDDEN');
      if (payment.status !== 'CREATED') {
        throw AppError.conflict(`Order is already ${payment.status}`, 'ERR_PAYMENT_INVALID_STATE');
      }

      const { token, baseUrl } = await getAccessToken();
      let captureData;
      try {
        const r = await axios.post(
          `${baseUrl}/v2/checkout/orders/${encodeURIComponent(sanitizedOrderId)}/capture`,
          {},
          { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, timeout: PAYPAL_HTTP_TIMEOUT_MS }
        );
        captureData = r.data;
      } catch (paypalErr) {
        process.stderr.write(`[PayPal] Capture order failed for ${sanitizedOrderId}: ${paypalErr?.message || paypalErr}\n`);
        throw AppError.badRequest('PayPal payment capture failed', 'ERR_PAYPAL_GATEWAY');
      }

      const orderStatus = String(captureData?.status || '').toUpperCase();
      if (orderStatus !== 'COMPLETED') {
        throw AppError.badRequest(`Order not completed (status: ${orderStatus})`, 'ERR_PAYMENT_INCOMPLETE');
      }
      if (String(captureData?.id || '') !== sanitizedOrderId) {
        throw AppError.badRequest('Captured order ID mismatch', 'ERR_PAYMENT_FAILED');
      }

      const { processCapturedPayment } = require('../lib/paymentProcessor');
      const result = await processCapturedPayment(payment, captureData, sanitizedOrderId);
      if (!result.success) {
        throw AppError.badRequest(result.error || 'Failed to process payment', 'ERR_PAYMENT_FAILED');
      }

      await logUserActivity(req, 'shop.payment.capture', { orderId: sanitizedOrderId, status: 'COMPLETED' });
      await writeAudit(req, 'shop.payment.capture', 'payment', payment.publicId, { orderId: sanitizedOrderId, status: 'COMPLETED' });

      const { calculateUserTotalResources } = require('../utils/resourceCalculator');
      const { totalResources } = await calculateUserTotalResources(result.user);

      return {
        ok: true,
        order: captureData,
        user: {
          coins: result.user.coins,
          resources: totalResources,
          baseResources: result.user.resources,
        },
      };
    });

    return res.json(payload);
  } catch (e) {
    next(e instanceof AppError ? e : AppError.internal('Failed to capture payment', 'ERR_PAYPAL_ORDER_CAPTURE'));
  }
});

module.exports = router;
