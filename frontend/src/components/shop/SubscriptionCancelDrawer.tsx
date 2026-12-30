'use client';

import React from 'react';
import { useTranslations, useFormatter } from 'next-intl';
import { AlertTriangle, Loader2, XCircle } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { LegalAgreementNotice } from '@/components/legal';
import { PayPalIcon, RazorpayIcon } from '@/components/admin/settings/Shared';
import { formatSubscriptionAmount, getSubscriptionCycleKey } from './subscriptionUtils';

export interface CancelableSubscription {
  id: string;
  provider: 'paypal' | 'razorpay';
  providerSubscriptionId: string;
  billingCycle: string;
  amount: number;
  currency: string;
  currentPeriodEnd?: string | null;
  planName?: string | null;
  username?: string | null;
}

interface SubscriptionCancelDrawerProps {
  subscription: CancelableSubscription | null;
  submitting: boolean;
  warningMessage?: string;
  onClose: () => void;
  onConfirm: () => void;
}

export function SubscriptionCancelDrawer({
  subscription,
  submitting,
  warningMessage,
  onClose,
  onConfirm,
}: SubscriptionCancelDrawerProps) {
  const tShop = useTranslations('Shop');
  const tCommon = useTranslations('Common');
  const format = useFormatter();

  const planName = subscription?.planName || tShop('plan');
  const periodEndLabel = subscription?.currentPeriodEnd
    ? format.dateTime(new Date(subscription.currentPeriodEnd), { dateStyle: 'medium' })
    : '—';

  return (
    <Drawer
      isOpen={Boolean(subscription)}
      onClose={() => { if (!submitting) onClose(); }}
      title={tShop('subscription.cancelTitle')}
      subtitle={tShop('subscription.cancelDesc')}
      icon={<XCircle className="text-red-500" size={20} />}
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
            disabled={!subscription || submitting}
            onClick={onConfirm}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-red-500 px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors hover:bg-red-600 disabled:opacity-50"
          >
            {submitting && <Loader2 size={14} className="animate-spin shrink-0" />}
            {tShop('subscription.confirmCancel')}
          </button>
        </div>
      }
    >
      {subscription && (
        <div className="flex flex-col gap-6 font-sans">
          <section className="border-b border-foreground/[0.07] pb-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-fg-body truncate">{planName}</h2>
                <p className="mt-1 font-mono text-[11px] text-fg-faint truncate">
                  {subscription.providerSubscriptionId}
                </p>
              </div>
              <div className="shrink-0 text-end">
                <p className="text-[10px] uppercase tracking-[0.08em] text-fg-faint">
                  {tShop('subscription.amount')}
                </p>
                <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                  {formatSubscriptionAmount(subscription.amount, subscription.currency)}{' '}
                  <span className="text-xs font-normal text-fg-dim">{subscription.currency}</span>
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
              {tShop('subscription.billingSummary')}
            </p>
            <div className="space-y-3">
              {subscription.username && (
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-fg-subtle">{tCommon('user')}</span>
                  <span className="font-medium text-fg-body">{subscription.username}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-fg-subtle">{tShop('subscription.billingCycle')}</span>
                <span className="font-medium text-fg-body">
                  {tShop(`subscription.${getSubscriptionCycleKey(subscription.billingCycle)}`)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-fg-subtle">{tShop('subscription.provider')}</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-fg-body">
                  {subscription.provider === 'razorpay' ? <RazorpayIcon size={13} /> : <PayPalIcon size={13} />}
                  {subscription.provider === 'razorpay' ? tShop('razorpay') : tShop('paypal')}
                </span>
              </div>
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-fg-subtle">{tShop('subscription.periodEnd')}</span>
                <span className="font-medium tabular-nums text-fg-body">{periodEndLabel}</span>
              </div>
            </div>
          </section>

          <div className="flex items-start gap-2.5 border-t border-foreground/[0.06] pt-5 text-fg-dim">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <p className="text-xs leading-relaxed">
              {warningMessage || tShop('subscription.cancelBody', { plan: planName })}
            </p>
          </div>
          <LegalAgreementNotice action="continue" />
        </div>
      )}
    </Drawer>
  );
}
