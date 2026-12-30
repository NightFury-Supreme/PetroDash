const axios = require('axios');
const Plan = require('../../models/Plan');
const Settings = require('../../models/Settings');
const { getRazorpayClient, describeRazorpayError } = require('../../lib/razorpay');
const { clearSettingsCache } = require('../../lib/settings');
const { withLock } = require('../../utils/lock');
const { formatCurrencyAmount, toRazorpaySubunits } = require('../../config/currencies');
const AppError = require('../../utils/AppError');
const {
  PAYPAL_CYCLE_SPEC,
  RAZORPAY_CYCLE_SPEC,
  buildProviderPlanKey,
} = require('./subscriptions.constants');

const HTTP_TIMEOUT_MS = 15000;

function isPayPalSandbox(paypalSettings) {
  return Boolean(paypalSettings?.sandbox);
}

async function ensurePayPalProduct(token, baseUrl, settings) {
  const sandbox = isPayPalSandbox(settings?.payments?.paypal);
  const field = sandbox ? 'subscriptionSandboxProductId' : 'subscriptionProductId';
  const existing = String(settings?.payments?.paypal?.[field] || '').trim();
  if (existing) return existing;

  return withLock(`paypal:sub:product:${sandbox ? 'sandbox' : 'live'}`, 10000, async () => {
    const freshSettings = await Settings.findOne({}).lean();
    const freshExisting = String(freshSettings?.payments?.paypal?.[field] || '').trim();
    if (freshExisting) return freshExisting;

    let res;
    try {
      res = await axios.post(
        `${baseUrl}/v1/catalogs/products`,
        {
          name: String(freshSettings?.siteName || settings?.siteName || 'PteroDash').slice(0, 120),
          description: 'Recurring hosting plan subscriptions',
          type: 'SERVICE',
          category: 'SOFTWARE',
        },
        {
          timeout: HTTP_TIMEOUT_MS,
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        }
      );
    } catch (err) {
      process.stderr.write(`[Subscriptions] PayPal product create failed: ${err?.response?.data ? JSON.stringify(err.response.data) : err.message}\n`);
      throw AppError.badRequest('Failed to initialize PayPal subscription product', 'ERR_PAYPAL_GATEWAY');
    }

    const productId = String(res.data?.id || '').trim();
    if (!productId) {
      throw AppError.badRequest('PayPal did not return a product ID', 'ERR_PAYPAL_GATEWAY');
    }

    await Settings.updateOne({}, { $set: { [`payments.paypal.${field}`]: productId } });
    await clearSettingsCache();
    return productId;
  });
}

async function ensurePayPalPlan({ plan, billingCycle, recurringAmount, firstCycleAmount = null, currency, paypalCtx }) {
  const { token, baseUrl, paypal, settings } = paypalCtx;
  const sandbox = isPayPalSandbox(paypal);
  const curr = String(currency || 'USD').toUpperCase();
  const recurringSubunits = toRazorpaySubunits(recurringAmount, curr);
  const hasTrialDiscount = firstCycleAmount !== null && firstCycleAmount > 0 && firstCycleAmount < recurringAmount;
  const trialSubunits = hasTrialDiscount ? toRazorpaySubunits(firstCycleAmount, curr) : null;
  const cacheKey = buildProviderPlanKey({
    provider: 'paypal',
    sandbox,
    currency: curr,
    billingCycle,
    recurringSubunits,
    trialSubunits,
  });

  const cached = plan.providerPlans?.[cacheKey];
  if (cached?.planId) return String(cached.planId);

  return withLock(`paypal:sub:plan:${plan.publicId}:${cacheKey}`, 10000, async () => {
    const freshPlan = await Plan.findById(plan._id).select('providerPlans').lean();
    const freshCached = freshPlan?.providerPlans?.[cacheKey];
    if (freshCached?.planId) return String(freshCached.planId);

    const productId = await ensurePayPalProduct(token, baseUrl, settings);
    const freq = PAYPAL_CYCLE_SPEC[billingCycle];
    const billingCycles = [];
    if (hasTrialDiscount) {
      billingCycles.push({
        frequency: freq,
        tenure_type: 'TRIAL',
        sequence: 1,
        total_cycles: 1,
        pricing_scheme: {
          fixed_price: {
            value: formatCurrencyAmount(firstCycleAmount, curr),
            currency_code: curr,
          },
        },
      });
    }
    billingCycles.push({
      frequency: freq,
      tenure_type: 'REGULAR',
      sequence: hasTrialDiscount ? 2 : 1,
      total_cycles: 0,
      pricing_scheme: {
        fixed_price: {
          value: formatCurrencyAmount(recurringAmount, curr),
          currency_code: curr,
        },
      },
    });

    let res;
    try {
      res = await axios.post(
        `${baseUrl}/v1/billing/plans`,
        {
          product_id: productId,
          name: `${plan.name} (${billingCycle})`.slice(0, 127),
          description: String(plan.description || plan.name).slice(0, 127),
          status: 'ACTIVE',
          billing_cycles: billingCycles,
          payment_preferences: {
            auto_bill_outstanding: true,
            setup_fee_failure_action: 'CANCEL',
            payment_failure_threshold: 3,
          },
        },
        {
          timeout: HTTP_TIMEOUT_MS,
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        }
      );
    } catch (err) {
      process.stderr.write(`[Subscriptions] PayPal plan create failed: ${err?.response?.data ? JSON.stringify(err.response.data) : err.message}\n`);
      throw AppError.badRequest('Failed to create PayPal subscription plan', 'ERR_PAYPAL_GATEWAY');
    }

    const providerPlanId = String(res.data?.id || '').trim();
    if (!providerPlanId) {
      throw AppError.badRequest('PayPal did not return a plan ID', 'ERR_PAYPAL_GATEWAY');
    }

    await Plan.updateOne(
      { _id: plan._id },
      { $set: { [`providerPlans.${cacheKey}`]: { planId: providerPlanId, productId, createdAt: new Date() } } }
    );
    return providerPlanId;
  });
}

async function ensureRazorpayPlan({ plan, billingCycle, recurringAmount, currency, rzpCfg }) {
  const curr = String(currency || 'USD').toUpperCase();
  const subunits = toRazorpaySubunits(recurringAmount, curr);
  const cacheKey = buildProviderPlanKey({
    provider: 'razorpay',
    sandbox: Boolean(rzpCfg.sandbox),
    currency: curr,
    billingCycle,
    recurringSubunits: subunits,
  });

  const cached = plan.providerPlans?.[cacheKey];
  if (cached?.planId) return String(cached.planId);

  return withLock(`razorpay:sub:plan:${plan.publicId}:${cacheKey}`, 10000, async () => {
    const freshPlan = await Plan.findById(plan._id).select('providerPlans').lean();
    const freshCached = freshPlan?.providerPlans?.[cacheKey];
    if (freshCached?.planId) return String(freshCached.planId);

    const client = getRazorpayClient(rzpCfg);
    const spec = RAZORPAY_CYCLE_SPEC[billingCycle];
    let created;
    try {
      created = await client.plans.create({
        period: spec.period,
        interval: spec.interval,
        item: {
          name: `${plan.name} (${billingCycle})`.slice(0, 120),
          amount: subunits,
          currency: curr,
          description: String(plan.description || plan.name).slice(0, 200),
        },
        notes: {
          planId: String(plan.publicId || ''),
          billingCycle,
        },
      });
    } catch (err) {
      process.stderr.write(`[Subscriptions] Razorpay plan create failed: ${describeRazorpayError(err)}\n`);
      throw AppError.badRequest('Failed to create Razorpay subscription plan', 'ERR_RAZORPAY_GATEWAY');
    }

    const providerPlanId = String(created?.id || '').trim();
    if (!providerPlanId) {
      throw AppError.badRequest('Razorpay did not return a plan ID', 'ERR_RAZORPAY_GATEWAY');
    }

    await Plan.updateOne(
      { _id: plan._id },
      { $set: { [`providerPlans.${cacheKey}`]: { planId: providerPlanId, createdAt: new Date() } } }
    );
    return providerPlanId;
  });
}

async function createPayPalSubscriptionRemote({ providerPlanId, brandName, returnUrl, cancelUrl, customId, paypalCtx }) {
  const { token, baseUrl } = paypalCtx;
  try {
    const res = await axios.post(
      `${baseUrl}/v1/billing/subscriptions`,
      {
        plan_id: providerPlanId,
        custom_id: String(customId || '').slice(0, 127),
        application_context: {
          brand_name: String(brandName || 'PteroDash').slice(0, 127),
          user_action: 'SUBSCRIBE_NOW',
          payment_method: { payer_selected: 'PAYPAL', payee_preferred: 'IMMEDIATE_PAYMENT_REQUIRED' },
          return_url: returnUrl,
          cancel_url: cancelUrl,
        },
      },
      {
        timeout: HTTP_TIMEOUT_MS,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      }
    );
    return res.data;
  } catch (err) {
    process.stderr.write(`[Subscriptions] PayPal subscription create failed: ${err?.response?.data ? JSON.stringify(err.response.data) : err.message}\n`);
    throw AppError.badRequest('Failed to create PayPal subscription', 'ERR_PAYPAL_GATEWAY');
  }
}

async function createRazorpaySubscriptionRemote({ providerPlanId, billingCycle, notes, rzpCfg }) {
  const client = getRazorpayClient(rzpCfg);
  const totalCountByCycle = { monthly: 120, quarterly: 40, 'semi-annual': 20, annual: 10 };
  try {
    return await client.subscriptions.create({
      plan_id: providerPlanId,
      customer_notify: 1,
      quantity: 1,
      total_count: totalCountByCycle[billingCycle] || 120,
      notes,
    });
  } catch (err) {
    process.stderr.write(`[Subscriptions] Razorpay subscription create failed: ${describeRazorpayError(err)}\n`);
    throw AppError.badRequest('Failed to create Razorpay subscription', 'ERR_RAZORPAY_GATEWAY');
  }
}

module.exports = {
  isPayPalSandbox,
  ensurePayPalProduct,
  ensurePayPalPlan,
  ensureRazorpayPlan,
  createPayPalSubscriptionRemote,
  createRazorpaySubscriptionRemote,
};
