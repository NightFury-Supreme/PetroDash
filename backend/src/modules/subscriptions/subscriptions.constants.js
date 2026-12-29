const RECURRING_CYCLES = new Set(['monthly', 'quarterly', 'semi-annual', 'annual']);

const CYCLE_MONTHS = {
  monthly: 1,
  quarterly: 3,
  'semi-annual': 6,
  annual: 12,
};

const PAYPAL_CYCLE_SPEC = {
  monthly: { interval_unit: 'MONTH', interval_count: 1 },
  quarterly: { interval_unit: 'MONTH', interval_count: 3 },
  'semi-annual': { interval_unit: 'MONTH', interval_count: 6 },
  annual: { interval_unit: 'YEAR', interval_count: 1 },
};

const RAZORPAY_CYCLE_SPEC = {
  monthly: { period: 'monthly', interval: 1 },
  quarterly: { period: 'monthly', interval: 3 },
  'semi-annual': { period: 'monthly', interval: 6 },
  annual: { period: 'yearly', interval: 1 },
};

const PAYPAL_SUB_ID_REGEX = /^I-[A-Z0-9]{6,40}$/i;
const RAZORPAY_SUB_ID_REGEX = /^sub_[A-Za-z0-9]{6,40}$/;
const RAZORPAY_PAY_ID_REGEX = /^pay_[A-Za-z0-9]{6,40}$/;
const PROVIDER_PLAN_KEY_REGEX = /^(paypal|razorpay)_(live|sandbox)_[A-Z]{3}_(monthly|quarterly|semi-annual|annual)_\d{1,15}(?:_t\d{1,15})?$/;

const ALLOWED_SUBSCRIPTION_STATUSES = new Set([
  'incomplete',
  'trialing',
  'active',
  'past_due',
  'paused',
  'canceled',
  'expired',
]);

function normalizePayPalStatus(raw) {
  const s = String(raw || '').toUpperCase();
  if (s === 'ACTIVE') return 'active';
  if (s === 'SUSPENDED') return 'paused';
  if (s === 'CANCELLED') return 'canceled';
  if (s === 'EXPIRED') return 'expired';
  if (s === 'APPROVAL_PENDING' || s === 'APPROVED') return 'incomplete';
  return 'incomplete';
}

function normalizeRazorpayStatus(raw) {
  const s = String(raw || '').toLowerCase();
  if (s === 'active' || s === 'authenticated') return 'active';
  if (s === 'paused') return 'paused';
  if (s === 'pending' || s === 'halted') return 'past_due';
  if (s === 'cancelled') return 'canceled';
  if (s === 'completed' || s === 'expired') return 'expired';
  return 'incomplete';
}

function isValidProviderSubId(provider, subId) {
  const clean = String(subId || '').trim();
  if (provider === 'razorpay') return RAZORPAY_SUB_ID_REGEX.test(clean);
  if (provider === 'paypal') return PAYPAL_SUB_ID_REGEX.test(clean);
  return false;
}

function inferProviderFromSubId(subId) {
  const clean = String(subId || '').trim();
  if (RAZORPAY_SUB_ID_REGEX.test(clean)) return 'razorpay';
  if (PAYPAL_SUB_ID_REGEX.test(clean)) return 'paypal';
  return null;
}

function buildProviderPlanKey({ provider, sandbox = false, currency, billingCycle, recurringSubunits, trialSubunits = null }) {
  const envTag = sandbox ? 'sandbox' : 'live';
  const base = `${provider}_${envTag}_${String(currency).toUpperCase()}_${billingCycle}_${Math.max(0, Math.floor(Number(recurringSubunits)))}`;
  const key = trialSubunits !== null && Number.isFinite(Number(trialSubunits))
    ? `${base}_t${Math.max(0, Math.floor(Number(trialSubunits)))}`
    : base;
  if (!PROVIDER_PLAN_KEY_REGEX.test(key)) {
    throw new Error('Invalid provider plan cache key');
  }
  return key;
}

module.exports = {
  RECURRING_CYCLES,
  CYCLE_MONTHS,
  PAYPAL_CYCLE_SPEC,
  RAZORPAY_CYCLE_SPEC,
  PAYPAL_SUB_ID_REGEX,
  RAZORPAY_SUB_ID_REGEX,
  RAZORPAY_PAY_ID_REGEX,
  ALLOWED_SUBSCRIPTION_STATUSES,
  normalizePayPalStatus,
  normalizeRazorpayStatus,
  isValidProviderSubId,
  inferProviderFromSubId,
  buildProviderPlanKey,
};
