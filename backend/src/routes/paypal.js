const express = require('express');
const axios = require('axios');
const { createRateLimiter } = require('../middleware/rateLimit');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { writeAudit } = require('../middleware/audit');
const { logUserActivity } = require('../middleware/userActivity');
const User = require('../models/User');
const Payment = require('../models/Payment');
const { getAccessToken } = require('../lib/paypal');
const { getSettings } = require('../lib/settings');
const { withLock } = require('../utils/lock');
const AppError = require('../utils/AppError');
const { buildIdFilter } = require('../utils/publicId');
const { extractUserId } = require('../utils/controllerHelpers');
const { formatCurrencyAmount } = require('../config/currencies');
const { resolveCheckoutQuote } = require('../modules/currency/currency.checkout');
const { preparePlanCheckout } = require('../lib/checkoutPrep');
const { handleFreePlanOrder, resolvePayPalRedirectUrls } = require('./paypalUtils');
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

router.post('/create-order', requireAuth, createRateLimiter(10, 60 * 1000, { prefix: 'rl:paypal:create:' }), async (req, res, next) => {
  try {
    const userId = extractUserId(req);
    if (!userId) throw AppError.unauthorized();

    const userDoc = await User.findOne(buildIdFilter(userId)).select('_id publicId username email firstName lastName').lean();
    if (!userDoc) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

    const { planId, topUpAmount, billingCycle = 'monthly', couponCode, currency } = req.body || {};
    if (topUpAmount !== undefined) return await handleCreateCreditTopUpOrder(req, res, { userDoc, topUpAmount, couponCode, currency });
    if (!planId) throw AppError.badRequest('planId is required', 'ERR_REQUIRED_FIELD');
    const {
      plan,
      billingCycle: resolvedCycle,
      discountAmount,
      finalPrice,
      couponCode: normalizedCouponCode,
      userSnapshot,
    } = await preparePlanCheckout(req, { userDoc, planId, billingCycle, couponCode });

    if (finalPrice === 0) {
      const settings = await getSettings();
      const siteCurrency = (settings?.localization?.currency || 'USD').toUpperCase();
      return await handleFreePlanOrder(req, res, {
        plan,
        billingCycle: resolvedCycle,
        couponCode: normalizedCouponCode,
        discountAmount,
        userId: userDoc._id,
        siteCurrency,
        userSnapshot,
      });
    }

    const { token, baseUrl, paypal, settings } = await getAccessToken({ requireEnabled: true });

    const { quote, paymentFields, metaFields } = resolveCheckoutQuote({
      baseAmount: finalPrice,
      requestedCurrency: currency,
      provider: 'paypal',
      settings,
    });

    const { returnUrl, cancelUrl } = resolvePayPalRedirectUrls(settings, '/plan/success', '/plan/cancel');
    const amountStr = formatCurrencyAmount(quote.chargedAmount, quote.chargedCurrency);
    const orderBody = {
      intent: 'CAPTURE',
      purchase_units: [{
        reference_id: String(plan.publicId),
        amount: { currency_code: quote.chargedCurrency, value: amountStr },
        description: `${plan.name} — ${resolvedCycle}`.slice(0, 127),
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
      ...paymentFields,
      status: 'CREATED',
      meta: {
        billingCycle: resolvedCycle,
        couponCode: normalizedCouponCode,
        discountAmount,
        isLifetime: resolvedCycle === 'lifetime' || Boolean(plan.billingOptions?.lifetime),
        ...metaFields,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        userSnapshot,
      },
    });

    await logUserActivity(req, 'shop.payment.create', { orderId: order.id, planId: plan.publicId, billingCycle: resolvedCycle, price: quote.chargedAmount, currency: quote.chargedCurrency, baseAmount: quote.baseAmount, baseCurrency: quote.baseCurrency });
    await writeAudit(req, 'shop.payment.create', 'payment', order.id, { planId: plan.publicId, billingCycle: resolvedCycle, price: quote.chargedAmount, currency: quote.chargedCurrency, baseAmount: quote.baseAmount, baseCurrency: quote.baseCurrency });
    return res.json(order);
  } catch (e) {
    next(e instanceof AppError ? e : AppError.internal('Failed to create PayPal order', 'ERR_PAYPAL_ORDER_CREATION'));
  }
});

router.post('/cancel-order', requireAuth, createRateLimiter(20, 60 * 1000, { prefix: 'rl:paypal:cancel:' }), async (req, res, next) => {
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

router.post('/capture-order', requireAuth, createRateLimiter(10, 60 * 1000, { prefix: 'rl:paypal:capture:' }), async (req, res, next) => {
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
      if (payment.status === 'COMPLETED') {
        const { calculateUserTotalResources } = require('../utils/resourceCalculator');
        const freshUser = await User.findById(payment.userId).lean();
        const { totalResources } = await calculateUserTotalResources(freshUser);
        return {
          ok: true,
          alreadyProcessed: true,
          paymentId: payment.publicId,
          user: { coins: freshUser?.coins, resources: totalResources, baseResources: freshUser?.resources },
        };
      }
      if (!['CREATED', 'PENDING'].includes(payment.status)) {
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
        paymentId: payment.publicId,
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
