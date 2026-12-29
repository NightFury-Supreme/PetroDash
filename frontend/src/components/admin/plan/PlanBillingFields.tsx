'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { RefreshCw, Infinity as InfinityIcon, Lock, Check } from 'lucide-react';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { getPlanCyclePricing, type RecurringBillingCycle } from '@/utils/planPricing';
import { FieldLabel, FieldHint, PlanInlineToggle, PLAN_INPUT_CLASS } from './PlanFormFields';

const RECURRING_CYCLES: RecurringBillingCycle[] = ['monthly', 'quarterly', 'semi-annual', 'annual'];
const DISCOUNT_KEY_BY_CYCLE: Partial<Record<RecurringBillingCycle, 'quarterly' | 'semiAnnual' | 'annual'>> = {
  quarterly: 'quarterly',
  'semi-annual': 'semiAnnual',
  annual: 'annual',
};

interface PlanBillingFieldsProps {
  billingOptions: {
    renewable: boolean;
    nonRenewable: boolean;
    lifetime: boolean;
  };
  availableBillingCycles: string[];
  billingCycleDiscounts?: {
    quarterly?: number;
    semiAnnual?: number;
    annual?: number;
  };
  pricePerMonth?: number | string;
  currency?: string;
  onChange: (field: string, value: string | number | boolean | string[] | null) => void;
  disabled?: boolean;
  lockBillingType?: boolean;
}

export function PlanBillingFields({
  billingOptions,
  availableBillingCycles,
  billingCycleDiscounts,
  pricePerMonth = 0,
  currency = 'USD',
  onChange,
  disabled = false,
  lockBillingType = false,
}: PlanBillingFieldsProps) {
  const t = useTranslations('Admin.plan');
  const isLifetime = Boolean(billingOptions?.lifetime);
  const cycles = availableBillingCycles.length > 0 ? availableBillingCycles : ['monthly'];
  const discountableCycles = RECURRING_CYCLES.filter((c) => c !== 'monthly');

  const setLifetimeMode = (lifetime: boolean) => {
    if (lockBillingType) return;
    if (lifetime) {
      onChange('billingOptions.lifetime', true);
      onChange('billingOptions.renewable', false);
      onChange('billingOptions.nonRenewable', false);
      onChange('availableBillingCycles', []);
      onChange('billingCycleDiscounts.quarterly', 0);
      onChange('billingCycleDiscounts.semiAnnual', 0);
      onChange('billingCycleDiscounts.annual', 0);
    } else {
      onChange('billingOptions.lifetime', false);
      onChange('billingOptions.renewable', true);
      onChange('billingOptions.nonRenewable', false);
      onChange('availableBillingCycles', cycles.length > 0 ? cycles : ['monthly']);
    }
  };

  const toggleCycle = (cycle: RecurringBillingCycle) => {
    const exists = cycles.includes(cycle);
    if (exists && cycles.length === 1) return;
    const next = exists ? cycles.filter((c) => c !== cycle) : [...cycles, cycle];
    onChange('availableBillingCycles', next);
  };

  return (
    <div className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
      <div className="flex flex-col gap-2.5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <span className="block text-xs font-medium text-fg-secondary">{t('billingType')}</span>
          {lockBillingType && <FieldHint>{t('billingTypeLockedHint')}</FieldHint>}
        </div>
        {lockBillingType ? (
          <div className="inline-flex w-fit shrink-0 items-center gap-1.5 text-xs font-medium text-fg-body">
            {isLifetime ? <InfinityIcon size={13} className="text-fg-dim" /> : <RefreshCw size={13} className="text-fg-dim" />}
            <span>{isLifetime ? t('billingLifetime') : t('billingRecurring')}</span>
            <Lock size={11} className="text-fg-faint" />
          </div>
        ) : (
          <PlanInlineToggle<'recurring' | 'lifetime'>
            value={isLifetime ? 'lifetime' : 'recurring'}
            disabled={disabled}
            onChange={(next) => setLifetimeMode(next === 'lifetime')}
            options={[
              { value: 'recurring', label: t('billingRecurring'), icon: RefreshCw },
              { value: 'lifetime', label: t('billingLifetime'), icon: InfinityIcon },
            ]}
          />
        )}
      </div>

      {!isLifetime && (
        <>
          <div className="pt-1">
            <ToggleSwitch
              label={t('allowAutoRenew')}
              description={t('allowAutoRenewDesc')}
              checked={billingOptions.renewable !== false}
              disabled={disabled}
              onChange={(checked) => onChange('billingOptions.renewable', checked)}
            />
          </div>

          <div className="py-4">
            <FieldLabel>{t('billingCyclesLabel')}</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {RECURRING_CYCLES.map((cycle) => {
                const active = cycles.includes(cycle);
                return (
                  <button
                    key={cycle}
                    type="button"
                    disabled={disabled}
                    aria-pressed={active}
                    onClick={() => toggleCycle(cycle)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-all duration-150 disabled:opacity-50 ${
                      active
                        ? 'border-foreground/15 bg-foreground/10 text-foreground'
                        : 'border-line-subtle bg-transparent text-fg-dim hover:bg-foreground/[0.04] hover:text-fg-body'
                    }`}
                  >
                    {active && <Check size={12} strokeWidth={2.5} className="shrink-0 text-[#FF5722]" />}
                    <span>{t(`cycle_${cycle.replace('-', '_')}`)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 pt-4">
            <div>
              <span className="block text-xs font-medium text-fg-secondary">{t('cycleDiscounts')}</span>
              <FieldHint>{t('cycleDiscountsDesc')}</FieldHint>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {discountableCycles.map((cycle) => {
                const fieldKey = DISCOUNT_KEY_BY_CYCLE[cycle]!;
                const isCycleEnabled = cycles.includes(cycle);
                const currentVal = billingCycleDiscounts?.[fieldKey] ?? 0;
                const preview = getPlanCyclePricing(
                  { pricePerMonth, billingCycleDiscounts },
                  cycle
                );
                return (
                  <div key={cycle} className={isCycleEnabled ? '' : 'opacity-45'}>
                    <FieldLabel>{t(`cycle_${cycle.replace('-', '_')}`)} (%)</FieldLabel>
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        max="99"
                        step="1"
                        disabled={disabled || !isCycleEnabled}
                        value={currentVal}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const num = raw === '' ? 0 : Math.max(0, Math.min(99, Number(raw)));
                          onChange(`billingCycleDiscounts.${fieldKey}`, num);
                        }}
                        className={`${PLAN_INPUT_CLASS} pe-8 tabular-nums`}
                      />
                      <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs text-fg-faint">
                        %
                      </span>
                    </div>
                    {isCycleEnabled && Number(pricePerMonth || 0) > 0 && (
                      <p className="mt-1.5 text-[11px] tabular-nums text-fg-faint">
                        {t('discountTotalPreview', {
                          total: preview.price.toFixed(2),
                          monthly: preview.perMonth.toFixed(2),
                          currency,
                        })}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
