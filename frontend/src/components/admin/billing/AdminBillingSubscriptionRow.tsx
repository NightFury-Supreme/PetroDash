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

interface AdminBillingSubscriptionRowProps {
  sub: AdminSubRow;
  busy: boolean;
  onAction: (sub: AdminSubRow, action: 'pause' | 'resume') => void;
  onRequestCancel: (sub: AdminSubRow) => void;
}

export function AdminBillingSubscriptionRow({
  sub,
  busy,
  onAction,
  onRequestCancel,
}: AdminBillingSubscriptionRowProps) {
  const t = useTranslations('AdminBilling');
  const tShop = useTranslations('Shop');
  const format = useFormatter();

  const nextDate = sub.currentPeriodEnd
    ? format.dateTime(new Date(sub.currentPeriodEnd), { dateStyle: 'medium' })
    : '—';
  const canPause = sub.status === 'active' && !sub.cancelAtPeriodEnd;
  const canResume = sub.status === 'paused';
  const canCancel = (sub.status === 'active' || sub.status === 'paused' || sub.status === 'past_due') && !sub.cancelAtPeriodEnd;

  return (
    <div
      className={`grid grid-cols-1 gap-4 px-5 py-4 transition-colors hover:bg-foreground/[0.015] ${SUBSCRIPTIONS_TABLE_COLS} lg:items-center`}
    >
      <div className="min-w-0">
        <p className="truncate font-mono text-xs font-medium text-fg-body" title={sub.providerSubscriptionId}>
          {sub.providerSubscriptionId}
        </p>
        <p className="mt-0.5 truncate text-[11px] tabular-nums text-fg-subtle">
          {t('subscriptions.renewsOn', { date: nextDate })}
        </p>
      </div>

      <div className="min-w-0">
        {sub.user?.id ? (
          <Link href={`/admin/users/${sub.user.id}`} className="group block w-fit max-w-full">
            <p className="truncate text-xs font-medium text-fg-secondary transition-colors group-hover:text-[#FF5722]">
              {sub.user.username}
            </p>
            <p className="truncate text-[11px] text-fg-faint">{sub.user.email}</p>
          </Link>
        ) : (
          <span className="text-xs text-fg-subtle">—</span>
        )}
      </div>

      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-xs font-medium text-fg-body">
          <Crown size={13} className="shrink-0 text-fg-dim" />
          <span className="truncate">{sub.plan?.name || '—'}</span>
        </div>
        <p className="mt-0.5 text-[11px] text-fg-subtle">
          {tShop(`subscription.${getSubscriptionCycleKey(sub.billingCycle)}`)}
        </p>
      </div>

      <div className="flex items-center gap-1.5 text-xs text-fg-secondary">
        {sub.provider === 'razorpay' ? <RazorpayIcon size={12} /> : <PayPalIcon size={12} />}
        <span>{sub.provider === 'razorpay' ? tShop('razorpay') : tShop('paypal')}</span>
      </div>

      <div className="min-w-0">
        <p className="text-sm font-semibold tabular-nums text-foreground">
          {formatSubscriptionAmount(sub.amount, sub.currency)}{' '}
          <span className="text-[10px] font-normal text-fg-dim">{sub.currency}</span>
        </p>
        <p className="mt-0.5 text-[11px] tabular-nums text-fg-subtle">
          {tShop('subscription.cycleCount', { count: sub.cycleCount })}
        </p>
      </div>

      <div>
        <StatusIndicator
          status={getSubscriptionStatusTone(sub.status, sub.cancelAtPeriodEnd)}
          label={sub.cancelAtPeriodEnd ? tShop('subscription.cancelsAtPeriodEnd') : tShop(`subscription.status.${sub.status}`)}
        />
      </div>

      <div className="flex items-center gap-1 lg:justify-end">
        {canPause && (
          <RowActionButton disabled={busy} onClick={() => onAction(sub, 'pause')} title={tShop('subscription.pause')}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Pause size={14} />}
          </RowActionButton>
        )}
        {canResume && (
          <RowActionButton variant="success" disabled={busy} onClick={() => onAction(sub, 'resume')} title={tShop('subscription.resume')}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
          </RowActionButton>
        )}
        {canCancel && (
          <RowActionButton variant="danger" disabled={busy} onClick={() => onRequestCancel(sub)} title={tShop('subscription.cancel')}>
            <XCircle size={14} />
          </RowActionButton>
        )}
        {!canPause && !canResume && !canCancel && <span className="text-xs text-fg-faint">—</span>}
      </div>
    </div>
  );
}
