'use client';

import { useState } from 'react';
import { useTranslations, useFormatter } from 'next-intl';
import { RefreshCw, Pause, Play, XCircle, Loader2 } from 'lucide-react';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { EmptyState } from '@/components/ui/EmptyState';
import { RowActionButton } from '@/components/ui/RowActionButton';
import { useToast } from '@/components/ui/ToastProvider';
import { PayPalIcon, RazorpayIcon } from '@/components/admin/settings/Shared';
import { useSubscriptions, type UserSubscriptionItem } from '@/hooks/shop/useSubscriptions';
import { SubscriptionCancelDrawer } from './SubscriptionCancelDrawer';
import {
  formatSubscriptionAmount,
  getSubscriptionCycleKey,
  getSubscriptionStatusTone,
} from './subscriptionUtils';

interface MySubscriptionsSectionProps {
  subscriptionsEnabled?: boolean;
}

const COLS = 'lg:grid-cols-[minmax(190px,1.4fr)_110px_130px_150px_125px_88px]';

export function MySubscriptionsSection({ subscriptionsEnabled = false }: MySubscriptionsSectionProps) {
  const t = useTranslations('Shop');
  const tCommon = useTranslations('Common');
  const tBackend = useTranslations('BackendErrors');
  const format = useFormatter();
  const { showError, showSuccess } = useToast();
  const { subscriptions, loading, actingId, mutate } = useSubscriptions(true);
  const [confirmCancel, setConfirmCancel] = useState<UserSubscriptionItem | null>(null);

  if (!subscriptionsEnabled && !loading && subscriptions.length === 0) return null;

  const statusLabel = (sub: UserSubscriptionItem) => {
    if (sub.cancelAtPeriodEnd) return t('subscription.cancelsAtPeriodEnd');
    return t(`subscription.status.${sub.status}`);
  };

  const handleAction = async (sub: UserSubscriptionItem, action: 'pause' | 'resume' | 'cancel') => {
    const res = await mutate(sub.id, action);
    if (!res.ok) {
      const code = res.errorCode || '';
      showError(code && tBackend.has(code) ? tBackend(code) : t('subscription.actionFailed'));
      return;
    }
    showSuccess(t(`subscription.${action}Success`));
    if (action === 'cancel') setConfirmCancel(null);
  };

  return (
    <section className="mt-10">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{t('subscription.mySubscriptions')}</h2>
        <p className="mt-0.5 text-xs text-fg-subtle">{t('subscription.mySubscriptionsDesc')}</p>
      </div>

      <div className="mt-4 w-full">
        {(subscriptions.length > 0 || loading) && (
          <div className={`hidden gap-4 lg:grid ${COLS} border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/30`}>
            <span>{t('plan')}</span>
            <span>{t('subscription.provider')}</span>
            <span>{t('subscription.amount')}</span>
            <span>{t('subscription.periodEnd')}</span>
            <span>{tCommon('status')}</span>
            <span className="text-end">{tCommon('action')}</span>
          </div>
        )}

        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
          {loading && subscriptions.length === 0 ? (
            Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className={`flex flex-col gap-3 px-4 py-4 sm:px-5 lg:grid lg:gap-4 ${COLS} lg:items-center animate-pulse`}>
                <div className="flex items-start justify-between gap-3 lg:contents">
                  <div className="flex items-center gap-3">
                    <div className="h-4 w-4 rounded bg-surface-card" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-28 rounded bg-surface-strong" />
                      <div className="hidden lg:block h-2.5 w-32 rounded bg-surface-card" />
                    </div>
                  </div>
                  <div className="h-3.5 w-16 rounded bg-surface-card lg:hidden" />
                </div>
                <div className="hidden lg:block h-3.5 w-16 rounded bg-surface-card" />
                <div className="grid grid-cols-2 gap-4 lg:contents">
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-16 rounded bg-surface-strong" />
                    <div className="h-2.5 w-12 rounded bg-surface-card" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-24 rounded bg-surface-card" />
                    <div className="h-2.5 w-16 rounded bg-surface-card" />
                  </div>
                </div>
                <div className="hidden lg:block h-3.5 w-16 rounded bg-surface-card" />
                <div className="flex justify-end gap-1.5">
                  <div className="h-7 w-7 rounded-md bg-surface-card" />
                  <div className="h-7 w-7 rounded-md bg-surface-card" />
                </div>
              </div>
            ))
          ) : subscriptions.length === 0 ? (
            <EmptyState icon={RefreshCw} title={t('subscription.empty')} />
          ) : (
            subscriptions.map((sub) => {
              const busy = actingId === sub.id;
              const nextDate = sub.currentPeriodEnd
                ? format.dateTime(new Date(sub.currentPeriodEnd), { dateStyle: 'medium' })
                : '—';
              const canPause = sub.status === 'active' && !sub.cancelAtPeriodEnd;
              const canResume = sub.status === 'paused';
              const canCancel = (sub.status === 'active' || sub.status === 'paused' || sub.status === 'past_due') && !sub.cancelAtPeriodEnd;

              return (
                <div
                  key={sub.id}
                  className={`flex flex-col gap-3 px-4 py-4 sm:px-5 transition-colors hover:bg-foreground/[0.015] lg:grid lg:gap-4 ${COLS} lg:items-center`}
                >
                  <div className="flex items-start justify-between gap-3 lg:contents">
                    <div className="flex min-w-0 items-center gap-2.5 lg:gap-3">
                      <RefreshCw size={15} className="shrink-0 text-fg-dim" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground lg:text-fg-body">
                          {sub.plan?.name || t('plan')}
                        </p>
                        <p className="mt-0.5 hidden lg:block truncate font-mono text-[11px] text-fg-faint" title={sub.providerSubscriptionId}>
                          {sub.providerSubscriptionId}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-fg-subtle lg:hidden">
                          {sub.provider === 'razorpay' ? <RazorpayIcon size={11} /> : <PayPalIcon size={11} />}
                          <span>{sub.provider === 'razorpay' ? t('razorpay') : t('paypal')}</span>
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 pt-0.5 lg:hidden">
                      <StatusIndicator
                        status={getSubscriptionStatusTone(sub.status, sub.cancelAtPeriodEnd)}
                        label={statusLabel(sub)}
                      />
                    </div>
                  </div>

                  <div className="hidden lg:flex items-center gap-1.5 text-xs text-fg-secondary">
                    {sub.provider === 'razorpay' ? <RazorpayIcon size={12} /> : <PayPalIcon size={12} />}
                    <span>{sub.provider === 'razorpay' ? t('razorpay') : t('paypal')}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-1 lg:contents lg:pt-0">
                    <div className="min-w-0">
                      <p className="mb-0.5 text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint lg:hidden">{t('subscription.amount')}</p>
                      <p className="text-sm font-semibold tabular-nums text-foreground">
                        {formatSubscriptionAmount(sub.amount, sub.currency)}{' '}
                        <span className="text-[10px] font-normal text-fg-dim">{sub.currency}</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-fg-subtle">
                        {t(`subscription.${getSubscriptionCycleKey(sub.billingCycle)}`)}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="mb-0.5 text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint lg:hidden">{t('subscription.periodEnd')}</p>
                      <p className="text-xs font-medium tabular-nums text-fg-secondary">{nextDate}</p>
                      {sub.cycleCount > 0 && (
                        <p className="mt-0.5 text-[11px] tabular-nums text-fg-subtle">
                          {t('subscription.cycleCount', { count: sub.cycleCount })}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="hidden lg:block">
                    <StatusIndicator
                      status={getSubscriptionStatusTone(sub.status, sub.cancelAtPeriodEnd)}
                      label={statusLabel(sub)}
                    />
                  </div>

                  <div className={`${!canPause && !canResume && !canCancel ? 'hidden lg:flex' : 'flex'} items-center justify-end gap-1.5`}>
                    {canPause && (
                      <RowActionButton disabled={busy} onClick={() => void handleAction(sub, 'pause')} title={t('subscription.pause')}>
                        {busy ? <Loader2 size={14} className="animate-spin" /> : <Pause size={14} />}
                      </RowActionButton>
                    )}
                    {canResume && (
                      <RowActionButton variant="success" disabled={busy} onClick={() => void handleAction(sub, 'resume')} title={t('subscription.resume')}>
                        {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                      </RowActionButton>
                    )}
                    {canCancel && (
                      <RowActionButton variant="danger" disabled={busy} onClick={() => setConfirmCancel(sub)} title={t('subscription.cancel')}>
                        <XCircle size={14} />
                      </RowActionButton>
                    )}
                    {!canPause && !canResume && !canCancel && <span className="hidden lg:inline text-xs text-fg-faint">—</span>}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <SubscriptionCancelDrawer
        subscription={
          confirmCancel
            ? {
                id: confirmCancel.id,
                provider: confirmCancel.provider,
                providerSubscriptionId: confirmCancel.providerSubscriptionId,
                billingCycle: confirmCancel.billingCycle,
                amount: confirmCancel.amount,
                currency: confirmCancel.currency,
                currentPeriodEnd: confirmCancel.currentPeriodEnd,
                planName: confirmCancel.plan?.name,
              }
            : null
        }
        submitting={Boolean(confirmCancel && actingId === confirmCancel.id)}
        onClose={() => setConfirmCancel(null)}
        onConfirm={() => confirmCancel && void handleAction(confirmCancel, 'cancel')}
      />
    </section>
  );
}
