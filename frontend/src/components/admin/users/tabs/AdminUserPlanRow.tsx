'use client';

import React from 'react';
import { useTranslations, useFormatter } from 'next-intl';
import { Crown, Trash2, Loader2, ShieldCheck } from 'lucide-react';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { RowActionButton } from '@/components/ui/RowActionButton';
import { PayPalIcon, RazorpayIcon } from '@/components/admin/settings/Shared';
import { getSubscriptionCycleKey, getSubscriptionStatusTone, type SubscriptionStatus } from '@/components/shop/subscriptionUtils';
import type { GroupedUserPlan } from './planGrantUtils';

export const USER_PLANS_TABLE_COLS =
  'lg:grid-cols-[minmax(190px,1.5fr)_68px_110px_135px_125px_115px_64px]';

interface AdminUserPlanRowProps {
  group: GroupedUserPlan;
  busy: boolean;
  readOnly?: boolean;
  onRequestRemove: (group: GroupedUserPlan) => void;
}

export function AdminUserPlanRow({ group, busy, readOnly = false, onRequestRemove }: AdminUserPlanRowProps) {
  const t = useTranslations('admin.users');
  const tShop = useTranslations('Shop');
  const tCommon = useTranslations('Common');
  const format = useFormatter();

  const plan = group.representative;
  const count = group.instances.length;
  const isLifetime = Boolean(plan.isLifetime || plan.billingCycle === 'lifetime');
  const cycleLabel = isLifetime
    ? t('lifetimeLabel')
    : tShop(`subscription.${getSubscriptionCycleKey(plan.billingCycle)}`);

  const linkedSub = plan.linkedSubscription || null;
  const expiresLabel = isLifetime
    ? t('neverExpires')
    : plan.expiresAt
      ? format.dateTime(new Date(plan.expiresAt), { dateStyle: 'medium' })
      : '—';

  const statusTone = linkedSub
    ? getSubscriptionStatusTone(linkedSub.status as SubscriptionStatus, linkedSub.cancelAtPeriodEnd)
    : 'active';
  const statusLabel = linkedSub
    ? (linkedSub.cancelAtPeriodEnd
        ? tShop('subscription.cancelsAtPeriodEnd')
        : tShop(`subscription.status.${linkedSub.status}`))
    : tCommon('active');

  return (
    <div
      className={`flex flex-col gap-3 px-4 py-4 sm:px-5 transition-colors hover:bg-foreground/[0.015] lg:grid lg:gap-4 ${USER_PLANS_TABLE_COLS} lg:items-center`}
    >
      <div className="flex items-start justify-between gap-3 lg:contents">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Crown size={14} className="shrink-0 text-fg-dim" />
            <p className="truncate text-sm font-medium text-foreground">{group.name}</p>
          </div>
          <p className="mt-0.5 truncate font-mono text-[11px] text-fg-faint">
            {count > 1 ? t('instancesCount', { count: format.number(count) }) : (plan.id || '—')}
          </p>
        </div>

        <div className="shrink-0 pt-0.5 lg:hidden">
          <StatusIndicator status={statusTone} label={statusLabel} size="sm" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:contents">
        <div className="text-xs font-medium tabular-nums text-fg-body">
          <span className="mb-0.5 block text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">
            {t('colQty')}
          </span>
          ×{format.number(count)}
        </div>

        <div className="text-xs font-medium text-fg-body">
          <span className="mb-0.5 block text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">
            {t('colCycle')}
          </span>
          {cycleLabel}
        </div>

        <div className="min-w-0 text-xs text-fg-secondary">
          <span className="mb-0.5 block text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">
            {t('colSource')}
          </span>
          {linkedSub ? (
            <span className="inline-flex items-center gap-1.5">
              {linkedSub.provider === 'razorpay' ? <RazorpayIcon size={12} /> : <PayPalIcon size={12} />}
              <span>{linkedSub.provider === 'razorpay' ? tShop('razorpay') : tShop('paypal')}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-fg-dim">
              <ShieldCheck size={12} />
              <span className="truncate">{t('sourceManualOrOneTime')}</span>
            </span>
          )}
        </div>

        <div className="text-xs tabular-nums text-fg-secondary">
          <span className="mb-0.5 block text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">
            {t('colExpires')}
          </span>
          {expiresLabel}
        </div>
      </div>

      <div className="hidden lg:block">
        <StatusIndicator status={statusTone} label={statusLabel} size="sm" />
      </div>

      <div className="flex items-center justify-end">
        {!readOnly && (
          <RowActionButton
            variant={group.isLockedBySub ? 'default' : 'danger'}
            disabled={busy || group.isLockedBySub}
            onClick={() => onRequestRemove(group)}
            title={group.isLockedBySub ? t('cancelLinkedSubFirst') : t('removePlanInstance')}
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
          </RowActionButton>
        )}
      </div>
    </div>
  );
}
