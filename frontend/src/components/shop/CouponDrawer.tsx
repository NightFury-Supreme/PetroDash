'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight, ShieldCheck, Loader2, Flame, Package, RefreshCw, AlertCircle } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { useCurrency } from '@/hooks/useCurrency';
import { useValidateCoupon } from '@/hooks/shop/useValidateCoupon';
import { usePaymentGateways, type PaymentGatewayId } from '@/hooks/usePaymentGateways';
import { useCheckoutCurrency, formatCheckoutAmount, convertCheckoutPrice } from '@/hooks/useCheckoutCurrency';
import { LegalAgreementNotice } from '@/components/legal';
import { fetchAppConfig } from '@/utils/configCache';
import { getPlanAvailableCycles, getPlanCyclePricing, type BillingCycle } from '@/utils/planPricing';
import { CurrencySelector } from './CurrencySelector';
import { PaymentGatewayPicker } from './PaymentGatewayPicker';
import { getSubscriptionCycleKey } from './subscriptionUtils';
import type { ShopPlan } from '@/hooks/shop';
import {
  CheckoutSectionTitle,
  CheckoutBillingCyclePicker,
  CheckoutCouponInput,
  CheckoutTotalBox,
  ResourceRow,
  usePlanResourceItems,
} from './CouponDrawerResources';

interface CouponDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (couponCode: string, isFree?: boolean, gateway?: PaymentGatewayId | null, currency?: string | null, autoRenew?: boolean, billingCycle?: BillingCycle) => void;
  plan?: ShopPlan | null;
  loading?: boolean;
  isPopupProcessing?: boolean;
  subscriptionsEnabled?: boolean;
}

export function CouponDrawer({ isOpen, onClose, onConfirm, plan, loading = false, isPopupProcessing = false, subscriptionsEnabled = false }: CouponDrawerProps) {
  const t = useTranslations('Shop');
  const tCommon = useTranslations('Common');
  const tBackend = useTranslations('BackendErrors');
  const { currency } = useCurrency();
  const { gateways, configLoading } = usePaymentGateways();
  const [gateway, setGateway] = useState<PaymentGatewayId | null>(null);
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>('monthly');

  useEffect(() => {
    if (isOpen) void fetchAppConfig(true);
  }, [isOpen]);

  const availableCycles = getPlanAvailableCycles(plan);
  const effectiveCycle: BillingCycle = availableCycles.includes(selectedCycle) ? selectedCycle : availableCycles[0];
  const cyclePricing = getPlanCyclePricing(plan, effectiveCycle);

  const {
    couponCode,
    setCouponCode,
    validating,
    discountAmount,
    appliedCoupon,
    validateCoupon,
    clearAppliedDiscount,
  } = useValidateCoupon(plan?.id, effectiveCycle);

  const planName = plan?.name || '';
  const planPrice = cyclePricing.price;
  const finalPrice = Math.max(0, planPrice - discountAmount);
  const isLifetime = Boolean(plan?.lifetime);
  const redirectionLink = plan?.redirectionLink;
  const isPopular = Boolean(plan?.popular);
  const isPayable = finalPrice > 0 && !redirectionLink;

  const fx = useCheckoutCurrency(isOpen && isPayable, finalPrice, currency);
  const availableGateways = fx.compatibleGateways && fx.options
    ? gateways.filter((gw) => fx.compatibleGateways!.includes(gw))
    : gateways;
  const effectiveGateway: PaymentGatewayId =
    gateway && availableGateways.includes(gateway) ? gateway : (availableGateways[0] || 'paypal');
  const noCompatibleGateway = isPayable && !configLoading && !fx.loading && availableGateways.length === 0;
  const displayCurrency = isPayable ? fx.selectedCurrency : currency;
  const displayDecimals = isPayable ? fx.quote.decimals : 2;
  const formatDisplay = (baseAmt: number) =>
    formatCheckoutAmount(isPayable ? convertCheckoutPrice(baseAmt, fx.quote) : baseAmt, displayDecimals);
  const displayTotal = isPayable
    ? formatCheckoutAmount(fx.quote.chargedAmount, fx.quote.decimals)
    : finalPrice.toFixed(2);

  const resources = usePlanResourceItems(plan || undefined);
  const effectiveAutoRenew = Boolean(
    subscriptionsEnabled && !isLifetime && plan?.renewable !== false && isPayable
  );
  const rzpCouponBlocked = effectiveAutoRenew && effectiveGateway === 'razorpay' && Boolean(appliedCoupon);
  const checkoutDisabled =
    loading || isPopupProcessing || noCompatibleGateway || rzpCouponBlocked ||
    Boolean(isPayable && fx.quoteError) ||
    Boolean(isPayable && (configLoading || fx.loading));

  const cycleLabel = isLifetime ? t('lifetimeBadge') : t(`subscription.${getSubscriptionCycleKey(effectiveCycle)}`);
  const handleSelectCycle = (nextCycle: BillingCycle) => {
    setSelectedCycle(nextCycle);
    if (appliedCoupon) clearAppliedDiscount();
  };
  const handleConfirm = () => onConfirm(couponCode, finalPrice === 0, effectiveGateway, displayCurrency, effectiveAutoRenew, effectiveCycle);

  const showSetup = !redirectionLink;

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t('checkout')}
      subtitle={finalPrice === 0 ? t('completeOrder') : t('completePlanPurchase')}
      icon={<Package className="text-fg-secondary" size={20} />}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={loading || isPopupProcessing}
            onClick={onClose}
            className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-line px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-fg-dim transition-colors hover:bg-surface-4 hover:text-foreground disabled:opacity-50"
          >
            {tCommon('cancel')}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={checkoutDisabled}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors hover:bg-[#E64D1F] disabled:cursor-not-allowed disabled:border disabled:border-line disabled:bg-surface-4 disabled:text-fg-dim"
          >
            {loading || isPopupProcessing ? (
              <><Loader2 size={14} className="animate-spin shrink-0" />{t('processing')}</>
            ) : (
              <>
                {finalPrice === 0 ? t('claimPlan') : redirectionLink ? t('proceedToCheckout') : effectiveGateway === 'razorpay' ? t('payWithRazorpay') : t('payWithPayPal')}
                <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 rtl:rotate-180 shrink-0" />
              </>
            )}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-6 font-sans">
        <section className="border-b border-foreground/[0.07] pb-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-foreground">{planName}</h2>
                {isPopular && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#FF5722]">
                    <Flame className="h-3 w-3" />
                    {t('popular')}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-fg-subtle">
                {`${cycleLabel} · ${isLifetime || !effectiveAutoRenew ? t('oneTimePayment') : t('recurringSubscription')}`}
              </p>
            </div>
            <div className="shrink-0 text-start sm:text-end">
              <p className="text-[10px] uppercase tracking-[0.08em] text-fg-faint">{t('planPrice')}</p>
              <p className={`mt-0.5 text-xl font-semibold tabular-nums tracking-tight text-foreground transition-opacity duration-200 ${fx.quoteLoading && isPayable ? 'opacity-65' : 'opacity-100'}`}>
                {formatDisplay(planPrice)} <span className="text-xs font-normal text-fg-dim">{displayCurrency}</span>
              </p>
            </div>
          </div>
        </section>

        {resources.length > 0 && (
          <section>
            <CheckoutSectionTitle>{t('includedResources')}</CheckoutSectionTitle>
            <div className="mt-3 grid border-y border-foreground/[0.06] sm:grid-cols-2">
              {resources.map((resource, index) => (
                <ResourceRow key={resource.label} resource={resource} index={index} total={resources.length} />
              ))}
            </div>
          </section>
        )}

        {showSetup && (
          <section className="space-y-5">
            {!isLifetime && !redirectionLink && availableCycles.length > 1 && (
              <CheckoutBillingCyclePicker
                plan={plan}
                cycles={availableCycles}
                selectedCycle={effectiveCycle}
                currency={displayCurrency}
                formatPrice={formatDisplay}
                disabled={loading || isPopupProcessing}
                onSelect={handleSelectCycle}
              />
            )}

            {isPayable && fx.options && (
              <CurrencySelector
                currencies={fx.options.currencies}
                selectedCurrency={fx.selectedCurrency}
                baseCurrency={fx.baseCurrency}
                quote={fx.quote}
                quoteLoading={fx.quoteLoading}
                disabled={loading || isPopupProcessing}
                onChange={fx.setSelectedCurrency}
              />
            )}

            {isPayable && (
              <PaymentGatewayPicker
                gateways={availableGateways}
                totalActiveGateways={gateways.length}
                selectedCurrency={fx.selectedCurrency}
                selectedGateway={effectiveGateway}
                onSelect={setGateway}
              />
            )}

            {fx.quoteError && isPayable && (
              <p className="text-xs text-red-600 dark:text-red-400">
                {tBackend.has(fx.quoteError) ? tBackend(fx.quoteError) : t('currency.noCompatibleGateway', { currency: fx.selectedCurrency })}
              </p>
            )}
            {noCompatibleGateway && (
              <p className="text-xs text-red-600 dark:text-red-400">{t('currency.noCompatibleGateway', { currency: fx.selectedCurrency })}</p>
            )}

            <CheckoutCouponInput
              couponCode={couponCode}
              appliedCoupon={appliedCoupon}
              validating={validating}
              disabled={loading}
              onChange={setCouponCode}
              onApply={() => void validateCoupon(effectiveCycle)}
            />
          </section>
        )}

        <section className="space-y-4 border-t border-foreground/[0.06] pt-5">
          <CheckoutSectionTitle>{t('orderSummary')}</CheckoutSectionTitle>
          <div className="space-y-3 text-[13px]">
            <div className="flex items-center justify-between gap-4">
              <span className="text-fg-subtle">{t('plan')}</span>
              <span className="truncate font-medium text-fg-body">{planName}</span>
            </div>
            {!isLifetime && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-fg-subtle">{t('subscription.billingCycle')}</span>
                <span className="font-medium text-fg-body">{cycleLabel}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-4">
              <span className="text-fg-subtle">{t('price')}</span>
              <span className="font-medium tabular-nums text-fg-body">{formatDisplay(cyclePricing.fullPrice)} {displayCurrency}</span>
            </div>
            {cyclePricing.savings > 0 && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-fg-subtle">{t('subscription.cycleSavings', { percent: cyclePricing.discountPercent })}</span>
                <span className="font-medium tabular-nums text-emerald-500">-{formatDisplay(cyclePricing.savings)} {displayCurrency}</span>
              </div>
            )}
            {appliedCoupon && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-fg-subtle">{t('discount')} ({appliedCoupon})</span>
                <span className="font-medium tabular-nums text-emerald-500">-{formatDisplay(discountAmount)} {displayCurrency}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-4">
              <span className="text-fg-subtle">{t('paymentMethod')}</span>
              <span className="font-medium text-fg-body">
                {finalPrice === 0 ? t('freePaymentMethod') : redirectionLink ? t('externalCheckout') : effectiveGateway === 'razorpay' ? t('razorpay') : t('paypal')}
              </span>
            </div>
          </div>

          {effectiveAutoRenew && (
            <div className={`flex items-start gap-2 border-t border-foreground/[0.06] pt-3.5 text-xs leading-relaxed ${rzpCouponBlocked ? 'text-red-600 dark:text-red-400' : 'text-fg-dim'}`}>
              {rzpCouponBlocked ? <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fg-faint" />}
              <span>{rzpCouponBlocked ? t('subscription.razorpayCouponNote') : t('subscription.autoRenewHint')}</span>
            </div>
          )}

          <CheckoutTotalBox
            displayTotal={displayTotal}
            displayCurrency={displayCurrency}
            loading={fx.quoteLoading && isPayable}
          />

          <div className="flex items-start gap-2 text-fg-faint">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p className="text-[11px] leading-relaxed">
              {finalPrice === 0 ? t('freePlanNotice') : redirectionLink ? t('checkoutRedirectText') : effectiveGateway === 'razorpay' ? t('razorpayRedirectText') : t('paypalRedirectText')}
            </p>
          </div>
          <LegalAgreementNotice action="purchase" />
        </section>
      </div>
    </Drawer>
  );
}
