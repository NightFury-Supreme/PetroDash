'use client';

import { useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { ArrowUpRight, Check, Clock, Coins, Flame } from 'lucide-react';
import { MetricCard } from '@/components/dashboard/MetricCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { CreditTopUpDrawer } from './CreditTopUpDrawer';
import type { ValidatedTopUpCoupon } from '@/hooks/billing/useCreditTopUp';
import type { PaymentGatewayId } from '@/hooks/usePaymentGateways';
import {
  computeTopUpCredits,
  formatCoins,
  formatRunway,
  type BillingConfig,
  type BillingSummary,
  type CoinTransactionItem,
} from '@/utils/billing';

interface CreditTopUpViewProps {
  billingConfig: BillingConfig;
  summary: BillingSummary | null;
  transactions: CoinTransactionItem[];
  submitting: boolean;
  onValidateCoupon: (code: string, amount: number) => Promise<ValidatedTopUpCoupon>;
  onSubmitTopUp: (amount: number, couponCode?: string | null, gateway?: PaymentGatewayId | null, currency?: string | null) => void;
}

export function CreditTopUpView({
  billingConfig,
  summary,
  transactions,
  submitting,
  onValidateCoupon,
  onSubmitTopUp,
}: CreditTopUpViewProps) {
  const t = useTranslations('Shop');
  const tDashboard = useTranslations('Dashboard');
  const format = useFormatter();
  const currency = (summary?.currency || billingConfig.currency || 'USD').toUpperCase();
  const topUp = summary?.topUp || billingConfig.topUp;
  const presets = topUp.presetAmounts;

  const customInputRef = useRef<HTMLInputElement>(null);
  const [selectedPreset, setSelectedPreset] = useState<number | null>(null);
  const [customInput, setCustomInput] = useState<string>('');
  const [checkoutAmount, setCheckoutAmount] = useState<number | null>(null);

  const isPresetSelected = selectedPreset !== null;
  const customNumeric = Number(customInput);
  const customHasValue = customInput.trim().length > 0;
  const customValid =
    customHasValue &&
    Number.isFinite(customNumeric) &&
    customNumeric >= topUp.minAmount &&
    customNumeric <= topUp.maxAmount;
  const customCredits = customValid ? computeTopUpCredits(customNumeric, topUp) : 0;
  const activeAmount = isPresetSelected ? selectedPreset : customValid ? customNumeric : null;
  const activeCredits = activeAmount !== null ? computeTopUpCredits(activeAmount, topUp) : 0;
  const showCustomError = !isPresetSelected && customHasValue && !customValid;

  const handleTogglePreset = (preset: number) => {
    setSelectedPreset((prev) => (prev === preset ? null : preset));
  };

  const handleSelectCustom = () => {
    if (submitting || !isPresetSelected) return;
    setSelectedPreset(null);
    requestAnimationFrame(() => customInputRef.current?.focus());
  };

  return (
    <div className="w-full space-y-10 bg-background text-foreground">
      <section className="grid grid-cols-1 divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] sm:grid-cols-3 sm:divide-y-0">
        <MetricCard
          title={t('creditTopUp.currentBalance')}
          value={formatCoins(summary?.coins ?? 0)}
          subtitle={tDashboard('billing.coins')}
          bottomLabel={t('creditTopUp.rateLabel')}
          bottomValue={`${formatCoins(topUp.creditsPerCurrencyUnit)} / 1 ${currency}`}
          icon={<Coins size={14} />}
        />
        <MetricCard
          title={t('creditTopUp.activeBurn')}
          value={formatCoins(summary?.activeRunningHourlyRate ?? 0)}
          subtitle={tDashboard('billing.perHr')}
          bottomLabel={tDashboard('billing.totalIfAllRunning')}
          bottomValue={`${formatCoins(summary?.totalHourlyRate ?? 0)} ${tDashboard('billing.perHr')}`}
          icon={<Flame size={14} />}
        />
        <MetricCard
          title={t('creditTopUp.runway')}
          value={formatRunway(summary?.estimatedRunwayHours)}
          subtitle={tDashboard('billing.remaining')}
          bottomLabel={tDashboard('billing.running')}
          bottomValue={String(summary?.runningServerCount ?? 0)}
          icon={<Clock size={14} />}
        />
      </section>

      <section>
        <div>
          <h2 className="text-lg font-semibold text-foreground">{t('creditTopUp.title')}</h2>
          <p className="mt-0.5 text-xs text-fg-subtle">
            {t('creditTopUp.boundsHint', {
              min: format.number(topUp.minAmount),
              max: format.number(topUp.maxAmount),
              currency,
              rate: formatCoins(topUp.creditsPerCurrencyUnit),
            })}
          </p>
        </div>

        <div className="mt-5 grid grid-cols-2 border-t border-foreground/[0.06] sm:grid-cols-3 lg:grid-cols-5 lg:border-b lg:divide-x lg:divide-foreground/[0.06]">
          {presets.map((preset) => {
            const credits = computeTopUpCredits(preset, topUp);
            const selected = selectedPreset === preset;
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={selected}
                disabled={submitting}
                onClick={() => handleTogglePreset(preset)}
                className={`group flex flex-col justify-between border-b border-e border-foreground/[0.06] px-6 py-5 text-start transition-colors last:border-e-0 lg:border-b-0 lg:border-e-0 disabled:cursor-not-allowed disabled:opacity-45 ${
                  selected
                    ? 'bg-foreground/[0.045]'
                    : 'bg-transparent hover:bg-foreground/[0.02]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-lg font-semibold tracking-tight text-foreground tabular-nums">
                    {preset.toFixed(2)}{' '}
                    <span className="text-[10px] font-normal text-fg-dim">{currency}</span>
                  </span>
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                      selected
                        ? 'border-[#FF5722] bg-[#FF5722]'
                        : 'border-foreground/20 bg-transparent group-hover:border-foreground/40'
                    }`}
                  >
                    {selected && <Check size={10} className="text-white" strokeWidth={3} />}
                  </span>
                </div>
                <p className="mt-3 text-xs font-medium text-fg-subtle tabular-nums">
                  +{formatCoins(credits)} {tDashboard('billing.coins')}
                </p>
              </button>
            );
          })}
        </div>

        <article className="flex flex-col gap-4 border-b border-foreground/[0.06] px-6 py-4 md:flex-row md:items-center md:justify-between">
          <button
            type="button"
            onClick={handleSelectCustom}
            disabled={submitting}
            className={`flex min-w-0 items-center gap-3 text-start transition-opacity ${
              isPresetSelected ? 'cursor-pointer opacity-45 hover:opacity-75' : 'cursor-default'
            }`}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center text-foreground/50">
              <Coins className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-medium text-foreground/85">
                {t('creditTopUp.customAmount', { currency })}
              </h3>
              <p className="mt-0.5 text-xs text-foreground/35 tabular-nums">
                {isPresetSelected
                  ? `${selectedPreset.toFixed(2)} ${currency} (+${formatCoins(activeCredits)} ${tDashboard('billing.coins')})`
                  : customValid
                    ? `+${formatCoins(customCredits)} ${tDashboard('billing.coins')}`
                    : `${format.number(topUp.minAmount)} – ${format.number(topUp.maxAmount)} ${currency}`}
              </p>
            </div>
          </button>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-foreground/[0.06] pt-4 md:justify-end md:border-s md:border-t-0 md:ps-7 md:pt-0">
            <div
              onClick={handleSelectCustom}
              className={`relative w-36 ${isPresetSelected ? 'cursor-pointer' : ''}`}
            >
              <input
                ref={customInputRef}
                type="number"
                min={topUp.minAmount}
                max={topUp.maxAmount}
                step="0.01"
                value={customInput}
                disabled={submitting || isPresetSelected}
                placeholder={String(topUp.minAmount)}
                aria-label={t('creditTopUp.customAmount', { currency })}
                onChange={(e) => setCustomInput(e.target.value)}
                className={`h-9 w-full rounded-md border px-3 pe-11 text-sm outline-none transition-colors ${
                  isPresetSelected
                    ? 'pointer-events-none border-line-subtle bg-foreground/[0.02] text-fg-dim opacity-40'
                    : showCustomError
                      ? 'border-red-500/60 bg-surface-4 text-foreground focus:border-red-500'
                      : 'border-line bg-surface-4 text-foreground focus:border-[#FF5722]/60'
                }`}
              />
              <span
                className={`pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-[10px] font-medium ${
                  isPresetSelected ? 'text-fg-dim/40' : 'text-fg-dim'
                }`}
              >
                {currency}
              </span>
            </div>
            <button
              type="button"
              disabled={activeAmount === null || submitting}
              onClick={() => {
                if (activeAmount !== null) setCheckoutAmount(activeAmount);
              }}
              className="group flex h-9 shrink-0 items-center gap-2 rounded-md bg-[#FF5722] px-4 text-xs font-semibold text-white transition-all hover:bg-[#E64D1F] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {t('purchase')}
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </button>
          </div>
        </article>

        {showCustomError && (
          <p className="mt-2 text-xs text-red-600 dark:text-red-400">
            {t('creditTopUp.invalidAmountError', {
              min: format.number(topUp.minAmount),
              max: format.number(topUp.maxAmount),
              currency,
            })}
          </p>
        )}
      </section>

      <section>
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-foreground">{t('creditTopUp.recentActivity')}</h2>
          <p className="mt-1 text-xs text-fg-faint">{t('creditTopUp.recentActivityDesc')}</p>
        </div>

        <div className="w-full">
          <div className="hidden grid-cols-[2fr_1.2fr_1fr_1fr] gap-4 border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/25 md:grid">
            <span>{t('creditTopUp.colActivity')}</span>
            <span>{t('creditTopUp.colDate')}</span>
            <span className="text-end">{t('creditTopUp.colAmount')}</span>
            <span className="text-end">{t('creditTopUp.colBalance')}</span>
          </div>

          <div className="divide-y divide-foreground/[0.06] border-b border-foreground/[0.06]">
            {transactions.length === 0 ? (
              <EmptyState icon={Coins} title={t('creditTopUp.noTransactions')} />
            ) : (
              transactions.map((tx) => {
                const positive = tx.amount >= 0;
                return (
                  <div
                    key={tx.id}
                    className="grid grid-cols-1 gap-3 px-5 py-4 text-sm transition hover:bg-foreground/[0.015] md:grid-cols-[2fr_1.2fr_1fr_1fr] md:items-center"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Coins size={14} strokeWidth={1.5} className="shrink-0 text-fg-dim" />
                      <span className="truncate text-xs font-medium text-fg-body">
                        {tx.description || tx.type}
                      </span>
                    </div>
                    <div className="text-xs text-fg-dim">
                      {format.dateTime(new Date(tx.createdAt), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </div>
                    <div className={`tabular-nums text-xs font-medium md:text-end ${positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-fg-secondary'}`}>
                      {positive ? '+' : ''}{formatCoins(tx.amount)} {tDashboard('billing.coins')}
                    </div>
                    <div className="tabular-nums text-xs text-fg-dim md:text-end">
                      {formatCoins(tx.balanceAfter)} {tDashboard('billing.coins')}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      <CreditTopUpDrawer
        isOpen={checkoutAmount !== null}
        amount={checkoutAmount ?? topUp.minAmount}
        currency={currency}
        topUp={topUp}
        submitting={submitting}
        onClose={() => setCheckoutAmount(null)}
        onValidateCoupon={onValidateCoupon}
        onConfirm={(amt, code, gw, curr) => onSubmitTopUp(amt, code, gw, curr)}
      />
    </div>
  );
}
