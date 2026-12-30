'use client';

import React from 'react';
import { Loader2, Check } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useBillingConfig } from '@/hooks/billing';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import type { EggFormState, PlanOption } from './types';

interface EggFormPermissionsSectionProps {
  form: EggFormState;
  setForm: React.Dispatch<React.SetStateAction<EggFormState>>;
  plans: PlanOption[];
  loadingPlans: boolean;
}

export function EggFormPermissionsSection({
  form,
  setForm,
  plans,
  loadingPlans,
}: EggFormPermissionsSectionProps) {
  const t = useTranslations('admin.eggs');
  const format = useFormatter();
  const { isHourly } = useBillingConfig();

  return (
    <div className="animate-in fade-in duration-300">
      <section>
        <div className="flex items-center justify-between mb-0.5">
          <h2 className="text-base font-semibold text-foreground">{t('permissionsTags')}</h2>
        </div>
        <p className="text-sm text-fg-dim">{t('permissionsTagsDesc')}</p>

        <div className="mt-6 space-y-6">
          <div className="border-t border-foreground/[0.06]">
            <ToggleSwitch
              label={t('recommendedTemplate')}
              description={t('recommendedTemplateDesc')}
              checked={form.recommended}
              onChange={(checked) => setForm((f) => ({ ...f, recommended: checked }))}
            />
          </div>

          {!isHourly && (
          <div>
            <h3 className="text-sm font-medium text-foreground mb-1">{t('allowedPlans')}</h3>
            <p className="text-xs text-fg-dim mb-4">{t('allowedPlansDesc')}</p>

            {loadingPlans ? (
              <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-foreground/[0.02] border border-foreground/[0.06] text-sm text-fg-dim">
                <Loader2 size={14} className="animate-spin" /> {t('fetchingPlans')}
              </div>
            ) : (
              <div className="border-t border-foreground/[0.06] divide-y divide-foreground/[0.06]">
                {plans.map((p) => {
                  const id = String(p.id);
                  const name = p.name || id;
                  const price = p.pricePerMonth !== undefined ? Number(p.pricePerMonth) : 0;
                  const currency = p.currency || 'USD';
                  const selected =
                    form.allowedPlans.includes(id) || form.allowedPlans.includes(name);

                  return (
                    <button
                      type="button"
                      key={id}
                      onClick={() => {
                        if (selected) {
                          setForm((f) => ({
                            ...f,
                            allowedPlans: f.allowedPlans.filter((v) => v !== id && v !== name),
                          }));
                        } else {
                          setForm((f) => ({ ...f, allowedPlans: [...f.allowedPlans, id] }));
                        }
                      }}
                      className={`w-full flex items-center justify-between px-3.5 sm:px-5 py-3.5 sm:py-4 text-start transition-colors ${
                        selected ? 'bg-[#FF5722]/[0.06]' : 'hover:bg-foreground/[0.03]'
                      }`}
                    >
                      <div className="min-w-0 pe-3 sm:pe-4">
                        <span
                          className={`block truncate text-sm font-medium ${
                            selected ? 'text-foreground/90' : 'text-foreground/70'
                          }`}
                        >
                          {name}
                        </span>
                        <span className="block truncate mt-0.5 font-mono text-[11px] text-foreground/35">
                          {id}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 sm:gap-6 shrink-0">
                        <div>
                          <p className="text-[9px] uppercase tracking-[0.13em] text-fg-faint text-end">
                            {t('price')}
                          </p>
                          <p
                            className={`text-sm font-semibold tracking-tight tabular-nums mt-0.5 ${
                              selected ? 'text-foreground/90' : 'text-foreground/60'
                            }`}
                          >
                            {format.number(price > 0 ? price : 0, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}{' '}
                            <span className="text-[10px] font-normal text-foreground/25">
                              {currency}
                            </span>
                          </p>
                        </div>

                        <div
                          className={`flex items-center justify-center w-5 h-5 rounded-full border transition-colors shrink-0 ${
                            selected
                              ? 'bg-[#FF5722] border-[#FF5722] text-white'
                              : 'border-foreground/15 text-transparent'
                          }`}
                        >
                          <Check size={12} strokeWidth={3} />
                        </div>
                      </div>
                    </button>
                  );
                })}
                {plans.length === 0 && (
                  <div className="py-6 text-center text-xs text-foreground/25 italic">
                    {t('noPlansAvailable')}
                  </div>
                )}
              </div>
            )}
          </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default EggFormPermissionsSection;
