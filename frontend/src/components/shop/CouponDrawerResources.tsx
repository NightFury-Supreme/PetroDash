'use client';

import React from 'react';
import {
  Cpu,
  Database,
  Download,
  HardDrive,
  MemoryStick,
  Server,
  Network,
  Coins,
  Loader2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ShopPlan } from '@/hooks/shop';
import { getPlanCyclePricing, type BillingCycle } from '@/utils/planPricing';
import { getSubscriptionCycleKey } from './subscriptionUtils';

export function CheckoutBillingCyclePicker({
  plan,
  cycles,
  selectedCycle,
  currency,
  formatPrice,
  disabled = false,
  onSelect,
}: {
  plan?: ShopPlan | null;
  cycles: BillingCycle[];
  selectedCycle: BillingCycle;
  currency: string;
  formatPrice: (baseAmount: number) => string;
  disabled?: boolean;
  onSelect: (cycle: BillingCycle) => void;
}) {
  const t = useTranslations('Shop');
  if (cycles.length <= 1) return null;

  return (
    <div className="space-y-2">
      <CheckoutSectionTitle>{t('subscription.billingCycle')}</CheckoutSectionTitle>
      <div className="flex w-full items-center gap-2 overflow-x-auto scrollbar-none pb-1">
        {cycles.map((cycle, idx) => {
          const active = selectedCycle === cycle;
          const info = getPlanCyclePricing(plan, cycle);
          return (
            <React.Fragment key={cycle}>
              {idx > 0 && <span aria-hidden="true" className="h-6 w-px shrink-0 bg-foreground/15" />}
              <button
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => onSelect(cycle)}
                className={`relative flex min-w-[78px] shrink-0 flex-1 flex-col items-center justify-center gap-0.5 px-2 pb-2.5 pt-1 text-center transition-colors duration-200 disabled:opacity-50 ${
                  active ? 'text-foreground' : 'text-fg-dim hover:text-fg-body'
                }`}
              >
                <span className="flex max-w-full items-center gap-1 text-xs font-medium whitespace-nowrap">
                  <span className="truncate">{t(`subscription.${getSubscriptionCycleKey(cycle)}`)}</span>
                  {info.discountPercent > 0 && (
                    <span className="shrink-0 text-[10px] font-semibold tabular-nums text-emerald-500">
                      -{info.discountPercent}%
                    </span>
                  )}
                </span>
                <span className={`text-[11px] tabular-nums whitespace-nowrap ${active ? 'text-fg-secondary' : 'text-fg-faint'}`}>
                  {formatPrice(info.price)} {currency}
                </span>
                <span
                  aria-hidden="true"
                  className={`absolute bottom-0 left-1/2 h-[2px] w-7 -translate-x-1/2 rounded-full bg-[#FF5722] transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none ${
                    active ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                  }`}
                />
              </button>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

export function CheckoutSectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
      {children}
    </h2>
  );
}

export function ResourceRow({
  resource,
  index,
  total,
}: {
  resource: { label: string; value: string; icon: React.ReactNode };
  index: number;
  total: number;
}) {
  const isLastOdd = index === total - 1 && total % 2 !== 0;

  return (
    <div
      className={`flex items-center justify-between px-3.5 py-3 ${
        index % 2 === 1 && !isLastOdd ? 'sm:border-s sm:border-foreground/[0.06]' : ''
      } ${index >= 2 ? 'border-t border-foreground/[0.06]' : ''} ${
        index === 1 ? 'border-t border-foreground/[0.06] sm:border-t-0' : ''
      } ${isLastOdd ? 'sm:col-span-2' : ''}`}
    >
      <div className="flex items-center gap-2.5 text-fg-dim">
        {resource.icon}
        <span className="text-xs text-fg-subtle">{resource.label}</span>
      </div>
      <span className="text-xs font-semibold tabular-nums text-foreground">{resource.value}</span>
    </div>
  );
}

export function CheckoutCouponInput({
  couponCode,
  appliedCoupon,
  validating,
  disabled,
  onChange,
  onApply,
}: {
  couponCode: string;
  appliedCoupon: string | null;
  validating: boolean;
  disabled: boolean;
  onChange: (val: string) => void;
  onApply: () => void;
}) {
  const t = useTranslations('Shop');
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <label htmlFor="coupon" className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
          {t('couponCode')}
        </label>
        <span className="text-[11px] text-fg-faint">{t('optional')}</span>
      </div>
      <div className={`flex h-11 overflow-hidden rounded-lg border bg-surface-4 transition-colors ${
        appliedCoupon ? 'border-emerald-500/50' : 'border-line-subtle focus-within:border-[#FF5722]/60'
      }`}>
        <input
          id="coupon"
          value={couponCode}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') onApply(); }}
          placeholder={t('enterCouponCode')}
          aria-label={t('couponCode')}
          disabled={disabled || validating}
          className="min-w-0 flex-1 bg-transparent px-3.5 text-sm text-foreground outline-none placeholder:text-fg-faint disabled:opacity-50"
        />
        <button
          type="button"
          onClick={onApply}
          disabled={disabled || validating || !couponCode || couponCode === appliedCoupon}
          className="flex shrink-0 items-center justify-center border-s border-line-subtle px-4 text-xs font-medium text-fg-secondary transition-colors hover:bg-surface-card hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
        >
          {validating ? <Loader2 size={14} className="animate-spin" /> : appliedCoupon ? t('applied') : t('apply')}
        </button>
      </div>
    </div>
  );
}

export function CheckoutTotalBox({
  displayTotal,
  displayCurrency,
  loading,
}: {
  displayTotal: string;
  displayCurrency: string;
  loading: boolean;
}) {
  const t = useTranslations('Shop');
  return (
    <div className="rounded-lg border border-line-subtle bg-surface-4 p-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">{t('total')}</p>
          <p className={`mt-1 text-2xl font-semibold tabular-nums tracking-tight text-foreground transition-opacity duration-200 ${
            loading ? 'opacity-65' : 'opacity-100'
          }`}>
            {displayTotal}
          </p>
        </div>
        <span className="mb-1 text-xs font-medium text-fg-dim">{displayCurrency}</span>
      </div>
    </div>
  );
}

export function usePlanResourceItems(plan?: {
  productContent?: {
    recurrentResources?: { cpuPercent?: number; memoryMb?: number; diskMb?: number };
    serverLimit?: number;
    databases?: number;
    backups?: number;
    additionalAllocations?: number;
    coins?: number;
  };
} | null) {
  const t = useTranslations('Shop');
  const res = plan?.productContent?.recurrentResources || {};
  const cpu = res.cpuPercent && res.cpuPercent > 0 ? `${res.cpuPercent}%` : '0%';
  const memory = res.memoryMb && res.memoryMb > 0 ? `${res.memoryMb} MB` : '0 MB';
  const disk = res.diskMb && res.diskMb > 0 ? `${res.diskMb} MB` : '0 MB';
  const servers =
    plan?.productContent?.serverLimit && plan.productContent.serverLimit > 0
      ? `${plan.productContent.serverLimit}`
      : '0';

  const resources: Array<{ label: string; value: string; icon: React.ReactNode }> = [];
  if (res.cpuPercent && res.cpuPercent > 0)
    resources.push({ label: t('nameCpu'), value: cpu, icon: <Cpu className="h-3.5 w-3.5 shrink-0" /> });
  if (res.memoryMb && res.memoryMb > 0)
    resources.push({ label: t('nameMemory'), value: memory, icon: <MemoryStick className="h-3.5 w-3.5 shrink-0" /> });
  if (res.diskMb && res.diskMb > 0)
    resources.push({ label: t('nameDisk'), value: disk, icon: <HardDrive className="h-3.5 w-3.5 shrink-0" /> });
  if (plan?.productContent?.serverLimit && plan.productContent.serverLimit > 0)
    resources.push({ label: t('nameServerSlots'), value: servers, icon: <Server className="h-3.5 w-3.5 shrink-0" /> });
  if (plan?.productContent?.databases && plan.productContent.databases > 0)
    resources.push({
      label: t('nameDatabases'),
      value: String(plan.productContent.databases),
      icon: <Database className="h-3.5 w-3.5 shrink-0" />,
    });
  if (plan?.productContent?.backups && plan.productContent.backups > 0)
    resources.push({
      label: t('nameBackups'),
      value: String(plan.productContent.backups),
      icon: <Download className="h-3.5 w-3.5 shrink-0" />,
    });
  if (plan?.productContent?.additionalAllocations && plan.productContent.additionalAllocations > 0)
    resources.push({
      label: t('nameAllocations'),
      value: String(plan.productContent.additionalAllocations),
      icon: <Network className="h-3.5 w-3.5 shrink-0" />,
    });
  if (plan?.productContent?.coins && plan.productContent.coins > 0)
    resources.push({
      label: t('coins'),
      value: String(plan.productContent.coins),
      icon: <Coins className="h-3.5 w-3.5 shrink-0" />,
    });

  return resources;
}
