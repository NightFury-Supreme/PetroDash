'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Coins, AlertTriangle } from 'lucide-react';
import { calculateRateBreakdown, calculateMinimumStartCharge, formatCoins, type BillingRates } from '@/utils/billing';

interface HourlyCostBannerProps {
  limits: {
    memoryMb: number;
    cpuPercent: number;
    diskMb: number;
    backups: number;
    databases: number;
    allocations: number;
  };
  rates: BillingRates;
  coins: number;
  locationHourlyRate?: number;
  eggHourlyRate?: number;
  previousRate?: number | null;
  variant?: 'inline' | 'footer';
}

export function HourlyCostBanner({
  limits,
  rates,
  coins,
  locationHourlyRate = 0,
  eggHourlyRate = 0,
  previousRate = null,
  variant = 'inline',
}: HourlyCostBannerProps) {
  const t = useTranslations('Dashboard');
  const locale = useLocale();
  const breakdown = calculateRateBreakdown(limits, rates, { locationHourlyRate, eggHourlyRate });
  const minStart = calculateMinimumStartCharge(breakdown.hourly);
  const insufficient = previousRate === null
    ? coins < minStart
    : breakdown.hourly > previousRate && coins < minStart;
  const containerClass = variant === 'footer'
    ? 'border-b border-foreground/[0.06] pb-3.5 mb-3.5 space-y-1.5'
    : 'border-y border-foreground/[0.06] py-3.5 space-y-1.5';

  return (
    <div className={containerClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-fg-secondary">
          <Coins size={14} className="text-fg-dim" />
          <span>{t('billing.estimatedCost')}</span>
        </div>
        <div className="flex items-baseline gap-2 font-mono">
          {previousRate !== null && previousRate !== breakdown.hourly && (
            <span className="text-xs text-fg-dim line-through">{formatCoins(previousRate, locale)}</span>
          )}
          <span className="text-base font-semibold text-foreground">{formatCoins(breakdown.hourly, locale)}</span>
          <span className="text-xs text-fg-dim">{t('billing.perHr')}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-fg-dim">
        <span className="tabular-nums">
          {t('billing.estimateDailyMonthly', {
            daily: formatCoins(breakdown.daily, locale),
            monthly: formatCoins(breakdown.monthly, locale),
          })}
        </span>
        <span className="tabular-nums">
          {t('billing.yourBalance')}: <span className="font-mono text-fg-secondary">{formatCoins(coins, locale)}</span>
        </span>
      </div>

      {insufficient && (
        <div className="flex items-center gap-2 pt-0.5 text-xs text-red-600 dark:text-red-400">
          <AlertTriangle size={13} className="shrink-0" />
          <span>{t('billing.insufficientForHour', { required: formatCoins(minStart, locale), available: formatCoins(coins, locale) })}</span>
        </div>
      )}
    </div>
  );
}
