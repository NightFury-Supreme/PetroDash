const Payment = require('../models/Payment');
const { getRazorpayConfig, getRazorpayClient, describeRazorpayError } = require('../lib/razorpay');
const { prepareTopUpCheckout } = require('../lib/checkoutPrep');
const { toRazorpaySubunits } = require('../config/currencies');
const { resolveCheckoutQuote } = require('../modules/currency/currency.checkout');
const { logUserActivity } = require('../middleware/userActivity');
const { writeAudit } = require('../middleware/audit');
const AppError = require('../utils/AppError');

function buildRazorpayReceipt(prefix, fallbackId) {
  const raw = `${prefix}_${fallbackId || Date.now()}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  return raw || `rcpt_${Date.now().toString(36)}`;
}

async function handleCreateRazorpayTopUpOrder(req, res, { userDoc, topUpAmount, couponCode = null, currency }) {
  const {
    settings,
    amount,
    payableAmount,
    discountAmount,
    couponCode: appliedCouponCode,
    creditsPerCurrencyUnit,
    creditsToCredit,
    userSnapshot,
  } = await prepareTopUpCheckout(req, { userDoc, topUpAmount, couponCode });

  const cfg = await getRazorpayConfig({ requireEnabled: true });
  const { quote, paymentFields, metaFields } = resolveCheckoutQuote({
    baseAmount: payableAmount,
    requestedCurrency: currency,
    provider: 'razorpay',
    settings: cfg.settings || settings,
  });
  const payableSubunits = toRazorpaySubunits(quote.chargedAmount, quote.chargedCurrency);
  const client = getRazorpayClient(cfg);

  const referenceId = `topup_${Date.now()}_${String(userDoc.publicId || '').slice(-6)}`;
  let order;
  try {
    order = await client.orders.create({
      amount: payableSubunits,
      currency: quote.chargedCurrency,
      receipt: buildRazorpayReceipt('topup', referenceId),
      notes: {
        type: 'credit_topup',
        referenceId,
        userId: String(userDoc.publicId || ''),
        baseCurrency: quote.baseCurrency,
        baseAmount: String(quote.baseAmount),
      },
    });
  } catch (rzpErr) {
    process.stderr.write(`[RazorpayTopUp] Create order failed: ${describeRazorpayError(rzpErr)}\n`);
    throw AppError.badRequest('Razorpay payment initiation failed', 'ERR_RAZORPAY_GATEWAY');
  }

  await Payment.create({
    provider: 'razorpay',
    providerOrderId: order.id,
    userId: userDoc._id,
    itemType: 'credit_topup',
    ...paymentFields,
    status: 'CREATED',
    meta: {
      referenceId,
      topUpAmount: amount,
      originalAmount: amount,
      discountAmount,
      couponCode: appliedCouponCode,
      creditsPerCurrencyUnit,
      creditsToCredit,
      ...metaFields,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      userSnapshot,
    },
  });

  await logUserActivity(req, 'shop.payment.create', { orderId: order.id, itemType: 'credit_topup', price: quote.chargedAmount, currency: quote.chargedCurrency, baseAmount: quote.baseAmount, baseCurrency: quote.baseCurrency, credits: creditsToCredit, provider: 'razorpay' });
  await writeAudit(req, 'shop.payment.create', 'payment', order.id, { itemType: 'credit_topup', price: quote.chargedAmount, currency: quote.chargedCurrency, baseAmount: quote.baseAmount, baseCurrency: quote.baseCurrency, credits: creditsToCredit, provider: 'razorpay' });

  return res.json({
    id: order.id,
    entity: order.entity,
    amount: order.amount,
    currency: order.currency,
    keyId: cfg.keyId,
    name: settings?.siteName || 'PteroDash',
    baseAmount: quote.baseAmount,
    baseCurrency: quote.baseCurrency,
    exchangeRate: quote.effectiveRate,
    rateSource: quote.rateSource,
    rateTimestamp: metaFields.rateTimestamp,
  });
}

module.exports = { handleCreateRazorpayTopUpOrder, buildRazorpayReceipt };
