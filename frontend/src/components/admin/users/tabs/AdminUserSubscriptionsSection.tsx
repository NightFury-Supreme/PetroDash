'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Repeat } from 'lucide-react';
import { EmptyState } from '@/components/ui';
import {
  AdminBillingSubscriptionRow,
  SUBSCRIPTIONS_TABLE_COLS_NO_USER,
  type AdminSubRow,
} from '@/components/admin/billing/AdminBillingSubscriptionRow';
import { SubscriptionCancelDrawer } from '@/components/shop/SubscriptionCancelDrawer';

interface AdminUserSubscriptionsSectionProps {
  subscriptions: AdminSubRow[];
  actingSubId: string | null;
  subToCancel: AdminSubRow | null;
  readOnly?: boolean;
  onAction: (sub: AdminSubRow, action: 'pause' | 'resume' | 'cancel') => void;
  onRequestCancel: (sub: AdminSubRow | null) => void;
}

export function AdminUserSubscriptionsSection({
  subscriptions,
  actingSubId,
  subToCancel,
  readOnly = false,
  onAction,
  onRequestCancel,
}: AdminUserSubscriptionsSectionProps) {
  const t = useTranslations('admin.users');
  const tBilling = useTranslations('AdminBilling');
  const tShop = useTranslations('Shop');
  const tCommon = useTranslations('Common');
  const tLedger = useTranslations('Admin.ledger');

  return (
    <>
      <section>
        <div className="mb-4 sm:mb-5">
          <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('subscriptionsTitle')}</h3>
          <p className="mt-1.5 text-sm text-fg-dim">{t('subscriptionsDesc')}</p>
        </div>

        {subscriptions.length === 0 ? (
          <EmptyState icon={Repeat} title={t('noSubscriptionsForUser')} />
        ) : (
          <div>
            <div className={`hidden gap-4 lg:grid ${SUBSCRIPTIONS_TABLE_COLS_NO_USER} border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/30`}>
              <span>{tBilling('subscriptions.colSubscription')}</span>
              <span>{tCommon('plan')}</span>
              <span>{tLedger('provider')}</span>
              <span>{tLedger('amount')}</span>
              <span>{tCommon('status')}</span>
              <span className="text-end">{tCommon('action')}</span>
            </div>
            <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
              {subscriptions.map((sub) => (
                <AdminBillingSubscriptionRow
                  key={sub.id}
                  sub={sub}
                  hideUser
                  readOnly={readOnly}
                  busy={actingSubId === sub.id}
                  onAction={(target, action) => onAction(target, action)}
                  onRequestCancel={onRequestCancel}
                />
              ))}
            </div>
          </div>
        )}
      </section>

      <SubscriptionCancelDrawer
        subscription={
          subToCancel
            ? {
                id: subToCancel.id,
                provider: subToCancel.provider,
                providerSubscriptionId: subToCancel.providerSubscriptionId,
                billingCycle: subToCancel.billingCycle,
                amount: subToCancel.amount,
                currency: subToCancel.currency,
                currentPeriodEnd: subToCancel.currentPeriodEnd,
                planName: subToCancel.plan?.name,
                username: subToCancel.user?.username,
              }
            : null
        }
        submitting={Boolean(subToCancel && actingSubId === subToCancel.id)}
        warningMessage={
          subToCancel
            ? tBilling('subscriptions.cancelBody', {
                user: subToCancel.user?.username || tCommon('user'),
                plan: subToCancel.plan?.name || tShop('plan'),
              })
            : undefined
        }
        onClose={() => onRequestCancel(null)}
        onConfirm={() => subToCancel && onAction(subToCancel, 'cancel')}
      />
    </>
  );
}
