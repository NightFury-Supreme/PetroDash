'use client';

import React, { useMemo, useState } from 'react';
import { useTranslations, useFormatter } from 'next-intl';
import { Crown, Check, Loader2, ArrowRight, Minus, Plus, Infinity as InfinityIcon } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { SelectDropdown, SelectDropdownOption } from '@/components/ui';
import { useCurrency } from '@/hooks/useCurrency';
import {
  CheckoutSectionTitle,
  ResourceRow,
  usePlanResourceItems,
} from '@/components/shop/CouponDrawerResources';
import {
  DURATION_PRESETS,
  addMonthsPreview,
  resolveCycleForMonths,
  type StorePlanOption,
} from './planGrantUtils';

export type { StorePlanOption };

interface AdminAddPlanDrawerProps {
  isOpen: boolean;
  plans: StorePlanOption[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (planId: string, months: number, billingCycle: string) => Promise<void>;
}

export function AdminAddPlanDrawer({
  isOpen,
  plans,
  submitting,
  onClose,
  onSubmit,
}: AdminAddPlanDrawerProps) {
  const t = useTranslations('admin.users');
  const tCommon = useTranslations('Common');
  const { formatPrice } = useCurrency();
  const format = useFormatter();

  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [months, setMonths] = useState<number>(1);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setSelectedPlanId('');
      setMonths(1);
    }
  }

  const selectedPlan = useMemo(
    () => plans.find((p) => (p.id || '') === selectedPlanId) || null,
    [plans, selectedPlanId]
  );

  const isLifetime = Boolean(selectedPlan?.billingOptions?.lifetime);
  const safeMonths = isLifetime ? 0 : Math.max(1, Math.min(120, Math.floor(months) || 1));
  const resourceItems = usePlanResourceItems(selectedPlan);

  const options: SelectDropdownOption[] = useMemo(
    () =>
      plans.map((p) => {
        const planLifetime = Boolean(p.billingOptions?.lifetime);
        return {
          value: p.id || '',
          label: (
            <div className="flex w-full items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate font-medium">{p.name || p.id}</span>
                {p.enabled === false && (
                  <span className="shrink-0 text-[10px] uppercase tracking-wider text-fg-faint">
                    {tCommon('disabled')}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono text-xs text-fg-dim">
                  {planLifetime ? t('lifetimeLabel') : `${formatPrice(p.pricePerMonth || 0)}${t('perMonth')}`}
                </span>
                {selectedPlanId === p.id && <Check size={14} className="text-[#FF5722]" />}
              </div>
            </div>
          ),
        };
      }),
    [plans, selectedPlanId, formatPrice, t, tCommon]
  );

  const handleConfirm = async () => {
    if (!selectedPlan || submitting) return;
    const cycle = isLifetime ? 'lifetime' : resolveCycleForMonths(safeMonths);
    await onSubmit(selectedPlan.id || '', safeMonths, cycle);
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={() => { if (!submitting) onClose(); }}
      title={t('grantPlanDrawerTitle')}
      subtitle={t('grantPlanDrawerSubtitle')}
      icon={<Crown className="text-fg-secondary" size={20} />}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-line px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-fg-dim transition-colors hover:bg-surface-4 hover:text-foreground disabled:opacity-50"
          >
            {tCommon('cancel')}
          </button>
          <button
            type="button"
            disabled={!selectedPlan || submitting}
            onClick={() => void handleConfirm()}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors hover:bg-[#E64D1F] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {submitting ? (
              <>
                <Loader2 size={14} className="animate-spin shrink-0" />
                {t('grantPlan')}
              </>
            ) : (
              <>
                {t('grantPlan')}
                <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 rtl:rotate-180 shrink-0" />
              </>
            )}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-6 font-sans">
        <div>
          <label className="mb-2 block text-xs font-medium text-fg-dim">
            {tCommon('plan')}
          </label>
          <SelectDropdown
            value={selectedPlanId}
            onChange={(val) => {
              setSelectedPlanId(val);
              setMonths(1);
            }}
            options={options}
            disabled={submitting || plans.length === 0}
            placeholder={t('selectPlanToAdd')}
            className="w-full"
            buttonClassName="h-11 rounded-lg border border-line-subtle bg-surface-4 px-3.5 text-sm text-fg-secondary transition-colors hover:border-foreground/20 focus:border-[#FF5722]"
            menuClassName="bg-surface-3 border border-line rounded-lg p-2 shadow-2xl max-h-[260px]"
            renderSelected={(opt) => {
              if (!opt) return <span className="text-sm text-fg-subtle">{t('selectPlanToAdd')}</span>;
              const p = plans.find((item) => item.id === opt.value);
              return <span className="truncate text-sm font-medium text-foreground">{p?.name || opt.value}</span>;
            }}
          />
        </div>

        <div
          className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
            selectedPlan ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="overflow-hidden">
            {selectedPlan && (
              <div className="flex flex-col gap-6">
                <div className="flex items-center justify-between border-b border-foreground/[0.06] pb-4 text-[13px]">
                  <span className="text-fg-subtle">{t('colExpires')}</span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-foreground tabular-nums">
                    {isLifetime ? (
                      <>
                        <InfinityIcon size={13} className="text-[#FF5722]" />
                        {t('neverExpires')}
                      </>
                    ) : (
                      format.dateTime(addMonthsPreview(safeMonths), { dateStyle: 'medium' })
                    )}
                  </span>
                </div>

                {resourceItems.length > 0 && (
                  <section>
                    <CheckoutSectionTitle>{t('resourcesIncluded')}</CheckoutSectionTitle>
                    <div className="mt-3 grid border-y border-foreground/[0.06] sm:grid-cols-2">
                      {resourceItems.map((resource, index) => (
                        <ResourceRow
                          key={resource.label}
                          resource={resource}
                          index={index}
                          total={resourceItems.length}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {!isLifetime && (
                  <div>
                    <label htmlFor="admin-grant-months" className="mb-2 block text-xs font-medium text-fg-dim">
                      {t('durationLabel')}
                    </label>
                    <div className="flex h-11 overflow-hidden rounded-lg border border-line-subtle bg-surface-4">
                      <button
                        type="button"
                        disabled={submitting || safeMonths <= 1}
                        onClick={() => setMonths((m) => Math.max(1, m - 1))}
                        className="flex w-11 items-center justify-center border-e border-line-subtle text-fg-subtle transition-colors hover:bg-surface-card hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <Minus size={14} />
                      </button>
                      <input
                        id="admin-grant-months"
                        type="number"
                        min={1}
                        max={120}
                        step={1}
                        disabled={submitting}
                        value={safeMonths}
                        onChange={(e) => {
                          const val = Math.floor(Number(e.target.value));
                          setMonths(Number.isFinite(val) ? Math.max(1, Math.min(120, val)) : 1);
                        }}
                        className="min-w-0 flex-1 bg-transparent px-4 text-center text-[13px] font-medium text-foreground outline-none tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                      <button
                        type="button"
                        disabled={submitting || safeMonths >= 120}
                        onClick={() => setMonths((m) => Math.min(120, m + 1))}
                        className="flex w-11 items-center justify-center border-s border-line-subtle text-fg-subtle transition-colors hover:bg-surface-card hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <Plus size={14} />
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {DURATION_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          disabled={submitting}
                          onClick={() => setMonths(preset)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors tabular-nums ${
                            safeMonths === preset
                              ? 'border-[#FF5722]/60 text-[#FF5722]'
                              : 'border-foreground/[0.08] text-fg-dim hover:border-foreground/20 hover:text-foreground'
                          }`}
                        >
                          {t('monthsShort', { count: preset })}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <p className="border-s-2 border-foreground/20 ps-3 py-0.5 text-xs leading-relaxed text-fg-dim">
          {t('grantPlanNoAutoChargeNote')}
        </p>
      </div>
    </Drawer>
  );
}
