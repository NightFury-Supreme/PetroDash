const crypto = require('crypto');
const Payment = require('../models/Payment');
const UserPlan = require('../models/UserPlan');
const { getSettings } = require('../lib/settings');
const { getBillingConfig, isHourlyMode } = require('../modules/billing/billing.pricing');
const { activePlanFilter } = require('../modules/billing/billing.renewal');
const { logUserActivity } = require('../middleware/userActivity');
const { writeAudit } = require('../middleware/audit');
const { processCapturedPayment } = require('../lib/paymentProcessor');
const AppError = require('../utils/AppError');
const { PAYPAL_SUPPORTED_CURRENCIES } = require('../config/currencies');

function isValidHttpUrl(raw) {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function resolvePayPalRedirectUrls(settings, defaultSuccessPath, defaultCancelPath) {
  const configuredReturn = settings?.payments?.paypal?.returnUrl;
  const configuredCancel = settings?.payments?.paypal?.cancelUrl;
  const frontendBase = String(process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  const returnUrl = isValidHttpUrl(configuredReturn)
    ? configuredReturn.trim()
    : (isValidHttpUrl(frontendBase) ? `${frontendBase}${defaultSuccessPath}` : null);
  const cancelUrl = isValidHttpUrl(configuredCancel)
    ? configuredCancel.trim()
    : (isValidHttpUrl(frontendBase) ? `${frontendBase}${defaultCancelPath}` : null);
  if (!returnUrl || !cancelUrl) {
    throw AppError.badRequest('PayPal return/cancel URLs are not configured', 'ERR_PAYPAL_CONFIG');
  }
  return { returnUrl, cancelUrl };
}

async function assertPlanCheckoutAllowed(userId) {
  const activeSettings = await getSettings();
  if (isHourlyMode(activeSettings)) {
    throw AppError.forbidden('Plans are disabled in Pay-As-You-Go mode', 'ERR_FEATURE_DISABLED_IN_HOURLY_MODE');
  }
  const billingCfg = getBillingConfig(activeSettings);
  if (billingCfg.plans.allowPlanStacking === false) {
    const existingActive = await UserPlan.exists({
      userId,
      ...activePlanFilter(new Date()),
    });
    if (existingActive) {
      throw AppError.badRequest('Multiple active plans are not allowed', 'ERR_PLAN_STACKING_DISABLED');
    }
  }
}

function calcPrice(plan, billingCycle) {
  const monthly = Math.max(0, Number(plan.pricePerMonth || 0));
  const annual = Number(plan.pricePerYear || 0);
  switch (billingCycle) {
    case 'quarterly':
      return monthly * 3;
    case 'semi-annual':
      return monthly * 6;
    case 'annual':
      return annual > 0 ? annual : monthly * 12;
    case 'lifetime':
    case 'monthly':
    default:
      return monthly;
  }
}

async function handleFreePlanOrder(req, res, { plan, billingCycle, couponCode, discountAmount, userId, siteCurrency, userSnapshot }) {
  const freeOrderId = `FREE-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
  const payment = await Payment.create({
    provider: 'system',
    providerOrderId: freeOrderId,
    userId,
    planId: plan._id,
    amount: 0,
    currency: siteCurrency || 'USD',
    status: 'CREATED',
    meta: {
      billingCycle,
      couponCode: couponCode || null,
      discountAmount,
      isLifetime: billingCycle === 'lifetime' || Boolean(plan.billingOptions?.lifetime),
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      userSnapshot: userSnapshot || null,
    },
  });

  const result = await processCapturedPayment(payment, null, freeOrderId);
  if (!result.success) {
    throw AppError.badRequest(result.error || 'Failed to process plan order', 'ERR_ORDER_PROCESSING_FAILED');
  }

  await logUserActivity(req, 'shop.payment.capture', { orderId: freeOrderId, status: 'COMPLETED', bypassPaypal: true });
  await writeAudit(req, 'shop.payment.capture', 'payment', payment.publicId, { orderId: freeOrderId, status: 'COMPLETED', bypassPaypal: true });
  return res.json({ id: freeOrderId, status: 'COMPLETED', bypassPaypal: true });
}

module.exports = {
  PAYPAL_SUPPORTED_CURRENCIES,
  calcPrice,
  handleFreePlanOrder,
  assertPlanCheckoutAllowed,
  resolvePayPalRedirectUrls,
};
