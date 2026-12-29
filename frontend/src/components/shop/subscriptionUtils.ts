export type SubscriptionStatus =
  | 'incomplete'
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'paused'
  | 'canceled'
  | 'expired';

export function getSubscriptionStatusTone(
  status: SubscriptionStatus,
  cancelAtPeriodEnd: boolean
): 'success' | 'warning' | 'error' | 'neutral' {
  if (cancelAtPeriodEnd) return 'warning';
  if (status === 'active' || status === 'trialing') return 'success';
  if (status === 'paused' || status === 'incomplete') return 'warning';
  if (status === 'past_due') return 'error';
  return 'neutral';
}

export function getSubscriptionCycleKey(cycle?: string | null): string {
  const normalized = String(cycle || 'monthly').toLowerCase().replace('-', '_');
  if (normalized === 'quarterly') return 'cycle_quarterly';
  if (normalized === 'semi_annual') return 'cycle_semi_annual';
  if (normalized === 'annual') return 'cycle_annual';
  return 'cycle_monthly';
}

export function getCurrencyDecimalPlaces(currency?: string | null): number {
  const code = String(currency || 'USD').toUpperCase();
  if (['JPY', 'KRW', 'HUF', 'TWD', 'VND'].includes(code)) return 0;
  if (['BHD', 'IQD', 'JOD', 'KWD', 'OMR', 'TND'].includes(code)) return 3;
  return 2;
}

export function formatSubscriptionAmount(amount: number, currency?: string | null): string {
  const decimals = getCurrencyDecimalPlaces(currency);
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return (0).toFixed(decimals);
  return numeric.toFixed(decimals);
}
