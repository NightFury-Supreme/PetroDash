'use client';

import React from 'react';
import { useTranslations, useFormatter } from 'next-intl';
import { Pause, Play, XCircle, Loader2, Crown } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { RowActionButton } from '@/components/ui/RowActionButton';
import { PayPalIcon, RazorpayIcon } from '@/components/admin/settings/Shared';
import {
  formatSubscriptionAmount,
  getSubscriptionCycleKey,
  getSubscriptionStatusTone,
  type SubscriptionStatus,
} from '@/components/shop/subscriptionUtils';

export interface AdminSubRow {
  id: string;
  provider: 'paypal' | 'razorpay';
  providerSubscriptionId: string;
  billingCycle: string;
  status: SubscriptionStatus;
  amount: number;
  currency: string;
  currentPeriodEnd?: string | null;
  cycleCount: number;
  cancelAtPeriodEnd: boolean;
  user?: { id: string; username: string; email: string } | null;
  plan?: { id: string; name: string } | null;
  createdAt?: string;
}

export const SUBSCRIPTIONS_TABLE_COLS =
  'lg:grid-cols-[minmax(180px,1.35fr)_minmax(140px,1.15fr)_minmax(130px,1fr)_105px_120px_120px_92px]';

export const SUBSCRIPTIONS_TABLE_COLS_NO_USER =
  'lg:grid-cols-[minmax(180px,1.45fr)_minmax(140px,1.15fr)_110px_125px_125px_100px]';

interface AdminBillingSubscriptionRowProps {
  sub: AdminSubRow;
  busy: boolean;
  hideUser?: boolean;
  readOnly?: boolean;
  onAction: (sub: AdminSubRow, action: 'pause' | 'resume') => void;
  onRequestCancel: (sub: AdminSubRow) => void;
}

export function AdminBillingSubscriptionRow({
  sub,
  busy,
  hideUser = false,
  readOnly = false,
  onAction,
  onRequestCancel,
}: AdminBillingSubscriptionRowProps) {
  const t = useTranslations('AdminBilling');
  const tShop = useTranslations('Shop');
  const tCommon = useTranslations('Common');
  const format = useFormatter();

  const nextDate = sub.currentPeriodEnd
    ? format.dateTime(new Date(sub.currentPeriodEnd), { dateStyle: 'medium' })
    : '—';
  const canPause = sub.status === 'active' && !sub.cancelAtPeriodEnd;
  const canResume = sub.status === 'paused';
  const canCancel = (sub.status === 'active' || sub.status === 'paused' || sub.status === 'past_due') && !sub.cancelAtPeriodEnd;

  const hasActions = !readOnly && (canPause || canResume || canCancel);

  return (
    <div
      className={`flex flex-col gap-3 px-4 py-4 sm:px-5 transition-colors hover:bg-foreground/[0.015] lg:grid lg:gap-4 ${hideUser ? SUBSCRIPTIONS_TABLE_COLS_NO_USER : SUBSCRIPTIONS_TABLE_COLS} lg:items-center`}
    >
      <div className="flex items-start justify-between gap-3 lg:contents">
        <div className="min-w-0">
          <p className="truncate font-mono text-xs font-medium text-foreground lg:text-fg-body" title={sub.providerSubscriptionId}>
            {sub.providerSubscriptionId}
          </p>
          <p className="mt-0.5 truncate text-[11px] tabular-nums text-fg-subtle">
            {t('subscriptions.renewsOn', { date: nextDate })}
          </p>
        </div>

        <div className="shrink-0 pt-0.5 lg:hidden">
          <StatusIndicator
            status={getSubscriptionStatusTone(sub.status, sub.cancelAtPeriodEnd)}
            label={sub.cancelAtPeriodEnd ? tShop('subscription.cancelsAtPeriodEnd') : tShop(`subscription.status.${sub.status}`)}
            size="sm"
          />
        </div>
      </div>

      {!hideUser && (
        <div className="min-w-0">
          {sub.user?.id ? (
            <Link href={`/admin/users/${sub.user.id}`} className="group block w-fit max-w-full">
              <p className="truncate text-xs font-medium text-fg-secondary transition-colors group-hover:text-[#FF5722]">
                {sub.user.username}
              </p>
              <p className="truncate text-[11px] text-fg-faint">{sub.user.email}</p>
            </Link>
          ) : (
            <span className="text-xs text-fg-dim">{tCommon('deletedUser')}</span>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:contents">
        <div className="order-1 min-w-0 lg:order-none">
          <div className="flex items-center gap-1.5 text-xs font-medium text-fg-body">
            <Crown size={13} className="shrink-0 text-fg-dim" />
            <span className="truncate">{sub.plan?.name || '—'}</span>
          </div>
          <p className="mt-0.5 text-[11px] text-fg-subtle">
            {tShop(`subscription.${getSubscriptionCycleKey(sub.billingCycle)}`)}
          </p>
        </div>

        <div className="order-3 col-span-2 flex items-center gap-1.5 text-xs text-fg-secondary lg:col-span-1 lg:order-none">
          {sub.provider === 'razorpay' ? <RazorpayIcon size={12} /> : <PayPalIcon size={12} />}
          <span>{sub.provider === 'razorpay' ? tShop('razorpay') : tShop('paypal')}</span>
        </div>

        <div className="order-2 min-w-0 text-end lg:text-start lg:order-none">
          <p className="text-sm font-semibold tabular-nums text-foreground">
            {formatSubscriptionAmount(sub.amount, sub.currency)}{' '}
            <span className="text-[10px] font-normal text-fg-dim">{sub.currency}</span>
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-fg-subtle">
            {tShop('subscription.cycleCount', { count: sub.cycleCount })}
          </p>
        </div>
      </div>

      <div className="hidden lg:block">
        <StatusIndicator
          status={getSubscriptionStatusTone(sub.status, sub.cancelAtPeriodEnd)}
          label={sub.cancelAtPeriodEnd ? tShop('subscription.cancelsAtPeriodEnd') : tShop(`subscription.status.${sub.status}`)}
        />
      </div>

      <div className={`${hasActions ? 'flex' : 'hidden lg:flex'} items-center justify-end gap-1.5`}>
        {!readOnly && canPause && (
          <RowActionButton disabled={busy} onClick={() => onAction(sub, 'pause')} title={tShop('subscription.pause')}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Pause size={14} />}
          </RowActionButton>
        )}
        {!readOnly && canResume && (
          <RowActionButton variant="success" disabled={busy} onClick={() => onAction(sub, 'resume')} title={tShop('subscription.resume')}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
          </RowActionButton>
        )}
        {!readOnly && canCancel && (
          <RowActionButton variant="danger" disabled={busy} onClick={() => onRequestCancel(sub)} title={tShop('subscription.cancel')}>
            <XCircle size={14} />
          </RowActionButton>
        )}
        {!hasActions && <span className="hidden lg:inline text-xs text-fg-faint">—</span>}
      </div>
    </div>
  );
}
