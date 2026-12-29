const axios = require('axios');
const Payment = require('../models/Payment');
const { getAccessToken } = require('../lib/paypal');
const { prepareTopUpCheckout } = require('../lib/checkoutPrep');
const { formatCurrencyAmount } = require('../config/currencies');
const { resolveCheckoutQuote } = require('../modules/currency/currency.checkout');
const { logUserActivity } = require('../middleware/userActivity');
const { writeAudit } = require('../middleware/audit');
const AppError = require('../utils/AppError');
const { resolvePayPalRedirectUrls } = require('./paypalUtils');

const PAYPAL_HTTP_TIMEOUT_MS = 15000;

async function handleCreateCreditTopUpOrder(req, res, { userDoc, topUpAmount, couponCode = null, currency }) {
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

  const { token, baseUrl, paypal, settings: tokenSettings } = await getAccessToken({ requireEnabled: true });
  const activeSettings = tokenSettings || settings;
  const { quote, paymentFields, metaFields } = resolveCheckoutQuote({
    baseAmount: payableAmount,
    requestedCurrency: currency,
    provider: 'paypal',
    settings: activeSettings,
  });
  const { returnUrl, cancelUrl } = resolvePayPalRedirectUrls(activeSettings, '/shop?paypal=success', '/shop?paypal=cancel');

  const amountStr = formatCurrencyAmount(quote.chargedAmount, quote.chargedCurrency);
  const referenceId = `topup_${Date.now()}_${userDoc.publicId.slice(-6)}`;
  const orderBody = {
    intent: 'CAPTURE',
    purchase_units: [{
      reference_id: referenceId,
      amount: { currency_code: quote.chargedCurrency, value: amountStr },
      description: `Account credit top-up (${creditsToCredit} coins)`.slice(0, 127),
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
    process.stderr.write(`[PayPalTopUp] Create order failed: ${paypalErr?.message || paypalErr}\n`);
    throw AppError.badRequest('PayPal payment initiation failed', 'ERR_PAYPAL_GATEWAY');
  }

  await Payment.create({
    provider: 'paypal',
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

  await logUserActivity(req, 'shop.payment.create', { orderId: order.id, itemType: 'credit_topup', price: quote.chargedAmount, currency: quote.chargedCurrency, baseAmount: quote.baseAmount, baseCurrency: quote.baseCurrency, credits: creditsToCredit });
  await writeAudit(req, 'shop.payment.create', 'payment', order.id, { itemType: 'credit_topup', price: quote.chargedAmount, currency: quote.chargedCurrency, baseAmount: quote.baseAmount, baseCurrency: quote.baseCurrency, credits: creditsToCredit });
  return res.json(order);
}

module.exports = { handleCreateCreditTopUpOrder };
