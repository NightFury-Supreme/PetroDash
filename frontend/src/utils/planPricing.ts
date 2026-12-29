export const RECURRING_BILLING_CYCLES = ['monthly', 'quarterly', 'semi-annual', 'annual'] as const;

export type RecurringBillingCycle = (typeof RECURRING_BILLING_CYCLES)[number];
export type BillingCycle = RecurringBillingCycle | 'lifetime';

export interface PlanBillingCycleDiscounts {
  quarterly?: number;
  semiAnnual?: number;
  annual?: number;
}

export interface PricedPlanLike {
  pricePerMonth?: number | string;
  pricePerYear?: number | string;
  lifetime?: boolean;
  availableBillingCycles?: string[];
  billingOptions?: {
    lifetime?: boolean;
    renewable?: boolean;
    nonRenewable?: boolean;
  };
  billingCycleDiscounts?: PlanBillingCycleDiscounts;
}

export const CYCLE_MONTHS: Record<RecurringBillingCycle, number> = {
  monthly: 1,
  quarterly: 3,
  'semi-annual': 6,
  annual: 12,
};

const DISCOUNT_FIELD: Partial<Record<RecurringBillingCycle, keyof PlanBillingCycleDiscounts>> = {
  quarterly: 'quarterly',
  'semi-annual': 'semiAnnual',
  annual: 'annual',
};

function roundMoney(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function sanitizeDiscountPercent(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(99, roundMoney(num));
}

export function getPlanAvailableCycles(plan?: PricedPlanLike | null): BillingCycle[] {
  if (!plan) return ['monthly'];
  if (plan.lifetime || plan.billingOptions?.lifetime) return ['lifetime'];
  const raw = Array.isArray(plan.availableBillingCycles) ? plan.availableBillingCycles : [];
  const filtered = RECURRING_BILLING_CYCLES.filter((c) => raw.includes(c));
  return filtered.length > 0 ? filtered : ['monthly'];
}

export function getPlanCyclePricing(plan: PricedPlanLike | null | undefined, cycle: BillingCycle) {
  const monthly = Math.max(0, Number(plan?.pricePerMonth || 0));
  if (cycle === 'lifetime' || cycle === 'monthly') {
    const price = roundMoney(monthly);
    return { price, fullPrice: price, perMonth: price, discountPercent: 0, savings: 0, months: 1 };
  }
  const months = CYCLE_MONTHS[cycle];
  const fullPrice = roundMoney(monthly * months);
  const field = DISCOUNT_FIELD[cycle];
  const configuredDiscount = field ? sanitizeDiscountPercent(plan?.billingCycleDiscounts?.[field]) : 0;

  let price = fullPrice;
  let discountPercent = configuredDiscount;

  if (configuredDiscount > 0) {
    price = roundMoney(fullPrice * (1 - configuredDiscount / 100));
  } else if (cycle === 'annual' && Number(plan?.pricePerYear || 0) > 0) {
    price = roundMoney(Number(plan?.pricePerYear));
    if (fullPrice > 0 && price < fullPrice) {
      discountPercent = roundMoney(((fullPrice - price) / fullPrice) * 100);
    }
  }

  const savings = roundMoney(Math.max(0, fullPrice - price));
  const perMonth = roundMoney(price / months);
  return { price, fullPrice, perMonth, discountPercent, savings, months };
}
