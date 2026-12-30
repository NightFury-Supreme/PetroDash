import type { UserPlanItem } from '@/hooks/admin/users/types';

export interface StorePlanOption {
  id?: string;
  name?: string;
  pricePerMonth?: number;
  enabled?: boolean;
  billingOptions?: {
    renewable?: boolean;
    nonRenewable?: boolean;
    lifetime?: boolean;
  };
  productContent?: {
    recurrentResources?: { cpuPercent?: number; memoryMb?: number; diskMb?: number };
    serverLimit?: number;
    databases?: number;
    backups?: number;
    additionalAllocations?: number;
    coins?: number;
  };
  [key: string]: unknown;
}

export interface GroupedUserPlan {
  key: string;
  planId: string;
  name: string;
  representative: UserPlanItem;
  instances: UserPlanItem[];
  isLockedBySub: boolean;
}

export const DURATION_PRESETS = [1, 3, 6, 12] as const;

export function resolveCycleForMonths(months: number): string {
  if (months === 3) return 'quarterly';
  if (months === 6) return 'semi-annual';
  if (months === 12) return 'annual';
  return 'monthly';
}

export function addMonthsPreview(months: number): Date {
  const base = new Date();
  const day = base.getDate();
  base.setDate(1);
  base.setMonth(base.getMonth() + months);
  const maxDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  base.setDate(Math.min(day, maxDay));
  return base;
}

export function groupUserPlans(plans: UserPlanItem[], fallbackName: string): GroupedUserPlan[] {
  const groups = new Map<string, GroupedUserPlan>();
  for (const p of plans || []) {
    const planObj = typeof p.planId === 'object' && p.planId ? p.planId : null;
    const planId = planObj?.id || (typeof p.planId === 'string' ? p.planId : '') || '';
    const name = planObj?.name || fallbackName;
    const sub = p.linkedSubscription || null;
    const isLockedBySub = Boolean(
      sub && ['trialing', 'active', 'paused', 'past_due'].includes(sub.status) && !sub.cancelAtPeriodEnd
    );
    const isLifetime = Boolean(p.isLifetime || p.billingCycle === 'lifetime');
    const expiresDay = isLifetime
      ? 'never'
      : p.expiresAt
        ? new Date(p.expiresAt).toISOString().slice(0, 10)
        : 'none';
    const key = sub
      ? `sub:${p.id || sub.id}`
      : `manual:${planId}:${p.billingCycle || 'monthly'}:${expiresDay}:${p.status || 'active'}`;

    const existing = groups.get(key);
    if (existing) {
      existing.instances.push(p);
    } else {
      groups.set(key, {
        key,
        planId,
        name,
        representative: p,
        instances: [p],
        isLockedBySub,
      });
    }
  }
  return [...groups.values()];
}
