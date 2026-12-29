const CYCLE_MONTHS = {
  monthly: 1,
  quarterly: 3,
  'semi-annual': 6,
  annual: 12,
};

const DISCOUNT_FIELD_BY_CYCLE = {
  quarterly: 'quarterly',
  'semi-annual': 'semiAnnual',
  annual: 'annual',
};

function roundCurrency(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function sanitizeCycleDiscount(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(99, roundCurrency(num));
}

function getCycleDiscountPercent(plan, billingCycle) {
  const field = DISCOUNT_FIELD_BY_CYCLE[billingCycle];
  if (!field) return 0;
  return sanitizeCycleDiscount(plan?.billingCycleDiscounts?.[field]);
}

function calculatePlanCyclePrice(plan, billingCycle = 'monthly') {
  const monthly = Math.max(0, Number(plan?.pricePerMonth || 0));
  if (billingCycle === 'lifetime' || billingCycle === 'monthly') {
    return roundCurrency(monthly);
  }
  const months = CYCLE_MONTHS[billingCycle];
  if (!months) return roundCurrency(monthly);

  const fullPrice = monthly * months;
  const discountPercent = getCycleDiscountPercent(plan, billingCycle);
  if (discountPercent > 0) {
    return roundCurrency(fullPrice * (1 - discountPercent / 100));
  }
  if (billingCycle === 'annual') {
    const legacyAnnual = Number(plan?.pricePerYear || 0);
    if (legacyAnnual > 0) return roundCurrency(legacyAnnual);
  }
  return roundCurrency(fullPrice);
}

function normalizeBillingCycleDiscounts(raw, isLifetime = false) {
  if (isLifetime || !raw || typeof raw !== 'object') {
    return { quarterly: 0, semiAnnual: 0, annual: 0 };
  }
  return {
    quarterly: sanitizeCycleDiscount(raw.quarterly),
    semiAnnual: sanitizeCycleDiscount(raw.semiAnnual),
    annual: sanitizeCycleDiscount(raw.annual),
  };
}

module.exports = {
  CYCLE_MONTHS,
  DISCOUNT_FIELD_BY_CYCLE,
  roundCurrency,
  sanitizeCycleDiscount,
  normalizeBillingCycleDiscounts,
  getCycleDiscountPercent,
  calculatePlanCyclePrice,
};
