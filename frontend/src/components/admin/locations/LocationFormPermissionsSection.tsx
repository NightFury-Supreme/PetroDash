'use client';

import React from 'react';
import { Loader2, Check } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useBillingConfig } from '@/hooks/billing';
import type { LocationFormData, PlanOption } from './types';

interface LocationFormPermissionsSectionProps {
  form: LocationFormData;
  setForm: React.Dispatch<React.SetStateAction<LocationFormData>>;
  plans: PlanOption[];
  loadingPlans: boolean;
}

export function LocationFormPermissionsSection({
  form,
  setForm,
  plans,
  loadingPlans,
}: LocationFormPermissionsSectionProps) {
  const t = useTranslations('admin.locations');
  const tCommon = useTranslations('Common');
  const format = useFormatter();
  const { isHourly } = useBillingConfig();

  if (isHourly) return null;

  const togglePlan = (planId: string, planName?: string) => {
    setForm((f) => {
      const current = f.allowedPlans || [];
      const exists = current.includes(planId) || (planName ? current.includes(planName) : false);
      return {
        ...f,
        allowedPlans: exists
          ? current.filter((id) => id !== planId && id !== planName)
          : [...current, planId],
      };
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-medium text-foreground mb-1">{t('form.allowedPlans')}</h3>
        <p className="text-xs text-fg-dim mb-4">{t('form.allowedPlansDesc')}</p>
      </div>

      {loadingPlans ? (
        <div className="flex items-center gap-2 text-fg-dim text-sm">
          <Loader2 size={14} className="animate-spin" />
          <span>{tCommon('loadingPlans')}</span>
        </div>
      ) : plans.length === 0 ? (
        <p className="text-sm text-fg-dim">{tCommon('noPlansFound')}</p>
      ) : (
        <div className="border-t border-foreground/[0.06] divide-y divide-foreground/[0.06]">
          {plans.map((p) => {
            const id = String(p.id || '');
            const name = p.name || id;
            const price = p.pricePerMonth !== undefined ? Number(p.pricePerMonth) : 0;
            const currency = p.currency || 'USD';
            const selected =
              (form.allowedPlans || []).includes(id) ||
              (p.name ? (form.allowedPlans || []).includes(p.name) : false);

            return (
              <button
                type="button"
                key={id}
                onClick={() => togglePlan(id, p.name)}
                className="group w-full flex items-center justify-between gap-3 py-3 px-2 sm:px-2.5 text-start hover:bg-foreground/[0.03] cursor-pointer rounded-lg transition-colors select-none"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                      selected
                        ? 'border-[#FF5722] bg-[#FF5722] text-white'
                        : 'border-foreground/[0.15] bg-transparent group-hover:border-foreground/30'
                    }`}
                  >
                    {selected && <Check size={12} strokeWidth={3} />}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-foreground">{name}</div>
                    <div className="truncate font-mono text-[11px] text-foreground/35">{id}</div>
                  </div>
                </div>
                <div className="shrink-0 text-end">
                  <div className="text-xs font-medium text-foreground/80 tabular-nums whitespace-nowrap">
                    {format.number(price > 0 ? price : 0, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    {currency}
                  </div>
                  <div className="text-[10px] text-fg-faint">{t('price')}</div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
