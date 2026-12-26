const axios = require('axios');
const Payment = require('../models/Payment');
const { getSettings } = require('../lib/settings');
const { getAccessToken } = require('../lib/paypal');
const { isPayPalSupported, PAYPAL_SUPPORTED_CURRENCIES, formatCurrencyAmount } = require('../config/currencies');
const { getBillingConfig, computeTopUpCredits, roundCoins } = require('../modules/billing/billing.pricing');
const couponService = require('../modules/coupon/coupon.service');
const { logUserActivity } = require('../middleware/userActivity');
const { writeAudit } = require('../middleware/audit');
const AppError = require('../utils/AppError');
const { resolvePayPalRedirectUrls } = require('./paypalUtils');

const PAYPAL_HTTP_TIMEOUT_MS = 15000;

async function handleCreateCreditTopUpOrder(req, res, { userDoc, topUpAmount, couponCode = null }) {
  const settings = await getSettings();
  const billingConfig = getBillingConfig(settings);
  if (billingConfig.mode !== 'hourly') {
    throw AppError.forbidden('Credit top-up is only available in Pay-As-You-Go mode', 'ERR_FEATURE_DISABLED_IN_CLASSIC_MODE');
  }

  const amount = roundCoins(Number(topUpAmount));
  const { minAmount, maxAmount, creditsPerCurrencyUnit } = billingConfig.topUp;
  if (!Number.isFinite(amount) || amount < minAmount || amount > maxAmount) {
    throw AppError.badRequest(
      `Top-up amount must be between ${minAmount} and ${maxAmount}.`,
      'ERR_INVALID_TOPUP_AMOUNT',
      { minAmount, maxAmount }
    );
  }

  const siteCurrency = (settings?.localization?.currency || 'USD').toUpperCase();
  if (!isPayPalSupported(siteCurrency)) {
    throw AppError.badRequest(`Currency "${siteCurrency}" is not supported by PayPal`, 'ERR_UNSUPPORTED_CURRENCY', {
      supportedCurrencies: [...PAYPAL_SUPPORTED_CURRENCIES],
    });
  }

  const creditsToCredit = computeTopUpCredits(amount, billingConfig.topUp);
  if (creditsToCredit <= 0) {
    throw AppError.badRequest('Calculated credit amount must be positive', 'ERR_INVALID_TOPUP_AMOUNT');
  }

  let appliedCoupon = null;
  let payableAmount = amount;
  let discountAmount = 0;
  if (couponCode && typeof couponCode === 'string' && couponCode.trim()) {
    const validated = await couponService.validateTopUpCoupon(couponCode, amount);
    appliedCoupon = validated.coupon;
    discountAmount = validated.discountAmount;
    payableAmount = validated.finalPrice;
    if (payableAmount < 0.01) {
      throw AppError.badRequest('Coupon discount cannot reduce payable amount below 0.01', 'ERR_COUPON_NOT_APPLICABLE');
    }
  }

  const { token, baseUrl, paypal, settings: tokenSettings } = await getAccessToken({ requireEnabled: true });
  const { returnUrl, cancelUrl } = resolvePayPalRedirectUrls(tokenSettings || settings, '/shop?paypal=success', '/shop?paypal=cancel');

  const amountStr = formatCurrencyAmount(payableAmount, siteCurrency);
  const referenceId = `topup_${Date.now()}_${userDoc.publicId.slice(-6)}`;
  const orderBody = {
    intent: 'CAPTURE',
    purchase_units: [{
      reference_id: referenceId,
      amount: { currency_code: siteCurrency, value: amountStr },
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
    amount: Number(amountStr),
    currency: siteCurrency,
    status: 'CREATED',
    meta: {
      referenceId,
      topUpAmount: amount,
      originalAmount: amount,
      discountAmount,
      couponCode: appliedCoupon?.code || null,
      creditsPerCurrencyUnit,
      creditsToCredit,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      userSnapshot: {
        publicId: userDoc.publicId,
        username: userDoc.username,
        email: userDoc.email,
        firstName: userDoc.firstName,
        lastName: userDoc.lastName,
      },
    },
  });

  await logUserActivity(req, 'shop.payment.create', { orderId: order.id, itemType: 'credit_topup', price: Number(amountStr), credits: creditsToCredit });
  await writeAudit(req, 'shop.payment.create', 'payment', order.id, { itemType: 'credit_topup', price: Number(amountStr), credits: creditsToCredit });
  return res.json(order);
}

module.exports = { handleCreateCreditTopUpOrder };
