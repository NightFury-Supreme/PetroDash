'use client';

import React, { useState, useEffect } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowRight, Coins, Loader2, ShieldCheck, X } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import type { ValidatedTopUpCoupon } from '@/hooks/billing/useCreditTopUp';
import { usePaymentGateways, type PaymentGatewayId } from '@/hooks/usePaymentGateways';
import { useCheckoutCurrency, formatCheckoutAmount } from '@/hooks/useCheckoutCurrency';
import { fetchAppConfig } from '@/utils/configCache';
import { PayPalIcon, RazorpayIcon } from '@/components/admin/settings/Shared';
import { LegalAgreementNotice } from '@/components/legal';
import { CurrencySelector } from './CurrencySelector';
import { PaymentGatewayPicker } from './PaymentGatewayPicker';
import { computeTopUpCredits, formatCoins, type BillingTopUpConfig } from '@/utils/billing';

interface CreditTopUpDrawerProps {
  isOpen: boolean;
  amount: number;
  currency: string;
  topUp: BillingTopUpConfig;
  submitting: boolean;
  onClose: () => void;
  onValidateCoupon: (code: string, amount: number) => Promise<ValidatedTopUpCoupon>;
  onConfirm: (amount: number, couponCode?: string | null, gateway?: PaymentGatewayId | null, currency?: string | null) => void;
}

export function CreditTopUpDrawer({
  isOpen,
  amount,
  currency,
  topUp,
  submitting,
  onClose,
  onValidateCoupon,
  onConfirm,
}: CreditTopUpDrawerProps) {
  const t = useTranslations('Shop');
  const tBackend = useTranslations('BackendErrors');
  const tDashboard = useTranslations('Dashboard');
  const tCommon = useTranslations('Common');
  const locale = useLocale();
  const { gateways, configLoading } = usePaymentGateways();
  const [gateway, setGateway] = useState<PaymentGatewayId | null>(null);

  useEffect(() => {
    if (isOpen) {
      void fetchAppConfig(true);
    }
  }, [isOpen]);

  const [couponCode, setCouponCode] = useState('');
  const [validating, setValidating] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<ValidatedTopUpCoupon | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const resetKey = isOpen ? `open:${amount}` : 'closed';
  const [prevResetKey, setPrevResetKey] = useState(resetKey);

  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey);
    if (!isOpen) {
      setCouponCode('');
      setAppliedCoupon(null);
      setCouponError(null);
    }
  }

  const credits = computeTopUpCredits(amount, topUp);
  const discountAmount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  const finalPrice = appliedCoupon ? appliedCoupon.finalPrice : amount;
  const fx = useCheckoutCurrency(isOpen, finalPrice, currency);
  const availableGateways = fx.compatibleGateways && fx.options
    ? gateways.filter((gw) => fx.compatibleGateways!.includes(gw))
    : gateways;
  const effectiveGateway: PaymentGatewayId =
    (gateway && availableGateways.includes(gateway))
      ? gateway
      : (availableGateways[0] || 'paypal');
  const noCompatibleGateway = !configLoading && !fx.loading && availableGateways.length === 0;

  const handleApplyCoupon = async () => {
    if (!couponCode.trim() || validating || submitting) return;
    setValidating(true);
    setCouponError(null);
    try {
      const validated = await onValidateCoupon(couponCode, amount);
      setAppliedCoupon(validated);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : t('invalidCoupon'));
    } finally {
      setValidating(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t('checkout')}
      subtitle={t('creditTopUp.title')}
      icon={<Coins className="text-fg-secondary" size={22} />}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => onConfirm(amount, appliedCoupon?.code || null, effectiveGateway, fx.selectedCurrency)}
            disabled={submitting || configLoading || fx.loading || noCompatibleGateway || Boolean(fx.quoteError) || amount < topUp.minAmount || amount > topUp.maxAmount}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
              submitting || noCompatibleGateway
                ? 'bg-surface-4 text-fg-dim border border-line cursor-not-allowed'
                : 'bg-[#FF5722] text-white hover:bg-[#E64D1F] border border-transparent'
            }`}
          >
            {submitting ? (
              <>
                <Loader2 size={14} className="animate-spin shrink-0" />
                {t('processing')}
              </>
            ) : (
              <>
                {effectiveGateway === 'razorpay' ? t('payWithRazorpay') : t('payWithPayPal')}
                <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 rtl:rotate-180 shrink-0" />
              </>
            )}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-8 font-sans">
        <section className="border-b border-foreground/[0.07] pb-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center text-foreground/60">
                <Coins className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-fg-body">
                  +{formatCoins(credits, locale)} {tDashboard('billing.coins')}
                </h2>
                <p className="mt-0.5 text-[11px] text-fg-dim">
                  {formatCoins(topUp.creditsPerCurrencyUnit, locale)} {tDashboard('billing.coins')} / 1 {currency}
                </p>
              </div>
            </div>
            <div className="text-end shrink-0">
              <p className="text-[9px] uppercase tracking-[0.1em] text-fg-faint">{t('price')}</p>
              <p className="mt-0.5 text-xl font-semibold tracking-tight text-foreground tabular-nums">
                {amount.toFixed(2)} {currency}
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
              {t('orderSummary')}
            </p>
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-fg-subtle">{t('included')}</span>
                <span className="font-semibold text-foreground tabular-nums">+{formatCoins(credits, locale)} {tDashboard('billing.coins')}</span>
              </div>
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-fg-subtle">{t('price')}</span>
                <span className="font-semibold text-foreground tabular-nums">{amount.toFixed(2)} {currency}</span>
              </div>
              {appliedCoupon && (
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-fg-subtle flex items-center gap-1.5">
                    {t('discount')} ({appliedCoupon.code})
                    <button
                      type="button"
                      aria-label={tCommon('remove')}
                      onClick={() => { setAppliedCoupon(null); setCouponCode(''); setCouponError(null); }}
                      className="text-fg-dim hover:text-foreground"
                    >
                      <X size={12} />
                    </button>
                  </span>
                  <span className="font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                    -{discountAmount.toFixed(2)} {currency}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-fg-subtle">{t('paymentMethod')}</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-fg-secondary">
                  {effectiveGateway === 'razorpay' ? <RazorpayIcon size={13} /> : <PayPalIcon size={13} />}
                  {effectiveGateway === 'razorpay' ? t('razorpay') : t('paypal')}
                </span>
              </div>
            </div>
          </div>

          {fx.options && (
            <CurrencySelector
              currencies={fx.options.currencies}
              selectedCurrency={fx.selectedCurrency}
              baseCurrency={fx.baseCurrency}
              quote={fx.quote}
              quoteLoading={fx.quoteLoading}
              disabled={submitting}
              onChange={fx.setSelectedCurrency}
            />
          )}

          <PaymentGatewayPicker
            gateways={availableGateways}
            totalActiveGateways={gateways.length}
            selectedCurrency={fx.selectedCurrency}
            selectedGateway={effectiveGateway}
            onSelect={setGateway}
          />

          {fx.quoteError && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {tBackend.has(fx.quoteError) ? tBackend(fx.quoteError) : t('currency.noCompatibleGateway', { currency: fx.selectedCurrency })}
            </p>
          )}
          {noCompatibleGateway && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {t('currency.noCompatibleGateway', { currency: fx.selectedCurrency })}
            </p>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor="topup-coupon" className="text-xs font-medium text-fg-dim">
                {t('couponCode')}
              </label>
              <span className="text-[10px] text-fg-dim">{t('optional')}</span>
            </div>
            <div className={`flex h-11 overflow-hidden rounded-lg border bg-surface-4 ${
              appliedCoupon ? 'border-emerald-500/50' : couponError ? 'border-red-500/50' : 'border-line-subtle'
            }`}>
              <input
                id="topup-coupon"
                value={couponCode}
                onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); setCouponError(null); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void handleApplyCoupon(); } }}
                placeholder={t('enterCouponCode')}
                disabled={submitting || validating}
                className="min-w-0 flex-1 bg-transparent px-4 text-[13px] uppercase text-foreground outline-none placeholder:normal-case placeholder:text-fg-faint disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => void handleApplyCoupon()}
                disabled={submitting || validating || !couponCode.trim() || couponCode.trim() === appliedCoupon?.code}
                className="flex w-20 shrink-0 items-center justify-center border-s border-line-subtle text-xs font-medium text-fg-subtle transition-colors hover:bg-surface-card hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
              >
                {validating ? <Loader2 size={14} className="animate-spin" /> : appliedCoupon ? t('applied') : t('apply')}
              </button>
            </div>
            {couponError && <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{couponError}</p>}
          </div>

          <div className="rounded-lg border border-line-subtle bg-surface-4 p-4">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-[9px] uppercase tracking-[0.08em] text-fg-faint">{t('total')}</p>
                <p className={`mt-1 text-2xl font-semibold tracking-tight text-foreground tabular-nums transition-opacity duration-200 ${fx.quoteLoading ? 'opacity-65' : 'opacity-100'}`}>
                  {formatCheckoutAmount(fx.quote.chargedAmount, fx.quote.decimals)}
                </p>
                {fx.isConverted && (
                  <p className="mt-0.5 text-[11px] text-fg-faint tabular-nums">
                    {t('currency.baseAmountHint', { amount: finalPrice.toFixed(2), currency: fx.baseCurrency })}
                  </p>
                )}
              </div>
              <span className="mb-1 text-[11px] text-fg-faint">{fx.selectedCurrency}</span>
            </div>
          </div>

          <div className="flex items-start gap-2 text-fg-faint">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p className="text-[10px] leading-relaxed">
              {effectiveGateway === 'razorpay' ? t('razorpayRedirectText') : t('paypalRedirectText')}
            </p>
          </div>
          <LegalAgreementNotice action="topUp" />
        </section>
      </div>
    </Drawer>
  );
}
