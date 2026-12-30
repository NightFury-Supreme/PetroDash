const Payment = require('../models/Payment');
const { getRazorpayConfig, getRazorpayClient, describeRazorpayError } = require('../lib/razorpay');
const { getSettings } = require('../lib/settings');
const { preparePlanCheckout } = require('../lib/checkoutPrep');
const { logUserActivity } = require('../middleware/userActivity');
const { writeAudit } = require('../middleware/audit');
const AppError = require('../utils/AppError');
const { toRazorpaySubunits } = require('../config/currencies');
const { resolveCheckoutQuote } = require('../modules/currency/currency.checkout');
const { handleFreePlanOrder } = require('./paypalUtils');
const { buildRazorpayReceipt } = require('./razorpayTopUp');

async function handleCreateRazorpayPlanOrder(req, res, { userDoc, planId, billingCycle = 'monthly', couponCode, currency }) {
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

  const cfg = await getRazorpayConfig({ requireEnabled: true });

  const { quote, paymentFields, metaFields } = resolveCheckoutQuote({
    baseAmount: finalPrice,
    requestedCurrency: currency,
    provider: 'razorpay',
    settings: cfg.settings,
  });
  const subunits = toRazorpaySubunits(quote.chargedAmount, quote.chargedCurrency);

  const client = getRazorpayClient(cfg);
  let order;
  try {
    order = await client.orders.create({
      amount: subunits,
      currency: quote.chargedCurrency,
      receipt: buildRazorpayReceipt('plan', plan.publicId),
      notes: {
        type: 'plan',
        planId: String(plan.publicId || ''),
        billingCycle: resolvedCycle,
        couponCode: normalizedCouponCode || '',
        referenceId: String(plan.publicId || ''),
        userId: String(userDoc.publicId || ''),
        baseCurrency: quote.baseCurrency,
        baseAmount: String(quote.baseAmount),
      },
    });
  } catch (rzpErr) {
    process.stderr.write(`[Razorpay] Create order failed: ${describeRazorpayError(rzpErr)}\n`);
    throw AppError.badRequest('Razorpay payment initiation failed', 'ERR_RAZORPAY_GATEWAY');
  }

  await Payment.create({
    provider: 'razorpay',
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
      referenceId: String(plan.publicId || ''),
      ...metaFields,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      userSnapshot,
    },
  });

  await logUserActivity(req, 'shop.payment.create', { orderId: order.id, planId: plan.publicId, billingCycle: resolvedCycle, price: quote.chargedAmount, currency: quote.chargedCurrency, baseAmount: quote.baseAmount, baseCurrency: quote.baseCurrency, provider: 'razorpay' });
  await writeAudit(req, 'shop.payment.create', 'payment', order.id, { planId: plan.publicId, billingCycle: resolvedCycle, price: quote.chargedAmount, currency: quote.chargedCurrency, baseAmount: quote.baseAmount, baseCurrency: quote.baseCurrency, provider: 'razorpay' });
  return res.json({
    id: order.id,
    entity: order.entity,
    amount: order.amount,
    currency: order.currency,
    keyId: cfg.keyId,
    name: cfg.settings?.siteName || 'PteroDash',
    baseAmount: quote.baseAmount,
    baseCurrency: quote.baseCurrency,
    exchangeRate: quote.effectiveRate,
    rateSource: quote.rateSource,
    rateTimestamp: metaFields.rateTimestamp,
  });
}

module.exports = { handleCreateRazorpayPlanOrder };
