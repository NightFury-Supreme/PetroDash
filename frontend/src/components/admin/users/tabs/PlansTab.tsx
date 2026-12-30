'use client';

import React, { useMemo, useState } from 'react';
import { useTranslations, useFormatter } from 'next-intl';
import { Plus, Crown, Minus } from 'lucide-react';
import { useToast } from '@/components/ui/ToastProvider';
import { DeleteDrawer, EmptyState } from '@/components/ui';
import { AdminUserPlansSkeleton } from '@/components/skeletons/admin/user';
import type { AdminSubRow } from '@/components/admin/billing/AdminBillingSubscriptionRow';
import type { UserPlanItem } from '@/hooks/admin/users/types';
import { AdminUserPlanRow, USER_PLANS_TABLE_COLS } from './AdminUserPlanRow';
import { AdminAddPlanDrawer, type StorePlanOption } from './AdminAddPlanDrawer';
import { AdminUserSubscriptionsSection } from './AdminUserSubscriptionsSection';
import { groupUserPlans, type GroupedUserPlan } from './planGrantUtils';

export type StorePlanItem = StorePlanOption;

interface PlansTabProps {
  plans: UserPlanItem[];
  subscriptions?: AdminSubRow[];
  allPlans: unknown[];
  userId?: string;
  onAddPlan: (planId: string, months?: number, billingCycle?: string) => Promise<unknown>;
  onRemovePlan: (planId: string) => Promise<unknown>;
  onRemovePlanInstance: (instanceId: string) => Promise<unknown>;
  onManageSubscription?: (subscriptionId: string, action: 'pause' | 'resume' | 'cancel') => Promise<unknown>;
  onRefresh: () => void;
  isPlansLoading?: boolean;
  readOnly?: boolean;
}

export function PlansTab({
  plans,
  subscriptions = [],
  allPlans,
  onAddPlan,
  onRemovePlanInstance,
  onManageSubscription,
  onRefresh,
  isPlansLoading = false,
  readOnly = false,
}: PlansTabProps) {
  const t = useTranslations('admin.users');
  const tShop = useTranslations('Shop');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const format = useFormatter();
  const { showSuccess, showError } = useToast();

  const [isGrantOpen, setIsGrantOpen] = useState(false);
  const [grantSubmitting, setGrantSubmitting] = useState(false);
  const [busyGroupKey, setBusyGroupKey] = useState<string | null>(null);
  const [groupToRemove, setGroupToRemove] = useState<GroupedUserPlan | null>(null);
  const [removeCount, setRemoveCount] = useState<number>(1);
  const [actingSubId, setActingSubId] = useState<string | null>(null);
  const [subToCancel, setSubToCancel] = useState<AdminSubRow | null>(null);

  const typedPlans: StorePlanOption[] = useMemo(
    () =>
      (allPlans || []).map((item) =>
        item && typeof item === 'object' ? (item as StorePlanOption) : { id: String(item), name: String(item) }
      ),
    [allPlans]
  );

  const groupedPlans = useMemo(
    () => groupUserPlans(plans, t('unknownPlan')),
    [plans, t]
  );

  const showErrorCode = (err: unknown, fallback = 'error') => {
    const code = err instanceof Error ? err.message : '';
    showError(code && tErrorBackend.has(code) ? tErrorBackend(code) : (code || tCommon(fallback)));
  };

  const handleGrantPlan = async (planId: string, months: number, billingCycle: string) => {
    setGrantSubmitting(true);
    try {
      await onAddPlan(planId, months, billingCycle);
      showSuccess(t('planAddedSuccess'));
      setIsGrantOpen(false);
      onRefresh();
    } catch (err) {
      showErrorCode(err);
    } finally {
      setGrantSubmitting(false);
    }
  };

  const openRemoveDrawer = (group: GroupedUserPlan) => {
    setRemoveCount(1);
    setGroupToRemove(group);
  };

  const handleConfirmRemove = async () => {
    if (!groupToRemove) return;
    const maxCount = groupToRemove.instances.length;
    const qty = Math.max(1, Math.min(maxCount, removeCount));
    const targets = groupToRemove.instances.slice(0, qty);
    setBusyGroupKey(groupToRemove.key);
    try {
      for (const inst of targets) {
        if (inst.id) await onRemovePlanInstance(inst.id);
      }
      showSuccess(t('planRemovedSuccess'));
      setGroupToRemove(null);
      onRefresh();
    } catch (err) {
      showErrorCode(err);
      throw err;
    } finally {
      setBusyGroupKey(null);
    }
  };

  const handleSubscriptionAction = async (sub: AdminSubRow, action: 'pause' | 'resume' | 'cancel') => {
    if (!onManageSubscription) return;
    setActingSubId(sub.id);
    try {
      await onManageSubscription(sub.id, action);
      showSuccess(tShop(`subscription.${action}Success`));
      if (action === 'cancel') setSubToCancel(null);
      onRefresh();
    } catch (err) {
      showErrorCode(err);
    } finally {
      setActingSubId(null);
    }
  };

  if (isPlansLoading && plans.length === 0 && subscriptions.length === 0 && allPlans.length === 0) {
    return <AdminUserPlansSkeleton showHeader={true} />;
  }

  const removeMax = groupToRemove?.instances.length || 1;
  const safeRemoveCount = Math.max(1, Math.min(removeMax, removeCount));

  return (
    <div className="space-y-10">
      <AdminUserSubscriptionsSection
        subscriptions={subscriptions}
        actingSubId={actingSubId}
        subToCancel={subToCancel}
        readOnly={readOnly}
        onAction={(target, action) => void handleSubscriptionAction(target, action)}
        onRequestCancel={setSubToCancel}
      />

      <section>
        <div className="mb-4 sm:mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('activePlans')}</h3>
            <p className="mt-1.5 text-sm text-fg-dim">{t('activePlansDesc')}</p>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={() => setIsGrantOpen(true)}
              disabled={typedPlans.length === 0}
              className="inline-flex h-8 sm:h-[38px] self-start sm:self-auto shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-md sm:rounded-lg bg-[#FF5722] px-3.5 sm:px-4 text-xs font-medium text-white transition-colors hover:bg-[#F4511E] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={14} />
              {t('grantPlan')}
            </button>
          )}
        </div>

        {groupedPlans.length === 0 ? (
          <EmptyState icon={Crown} title={t('noPlansAssigned')} />
        ) : (
          <div>
            <div className={`hidden gap-4 lg:grid ${USER_PLANS_TABLE_COLS} border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/30`}>
              <span>{tCommon('plan')}</span>
              <span>{t('colQty')}</span>
              <span>{t('colCycle')}</span>
              <span>{t('colSource')}</span>
              <span>{t('colExpires')}</span>
              <span>{tCommon('status')}</span>
              <span className="text-end">{tCommon('action')}</span>
            </div>
            <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
              {groupedPlans.map((g) => (
                <AdminUserPlanRow
                  key={g.key}
                  group={g}
                  busy={busyGroupKey === g.key}
                  readOnly={readOnly}
                  onRequestRemove={openRemoveDrawer}
                />
              ))}
            </div>
          </div>
        )}
      </section>

      <AdminAddPlanDrawer
        isOpen={isGrantOpen}
        plans={typedPlans}
        submitting={grantSubmitting}
        onClose={() => setIsGrantOpen(false)}
        onSubmit={handleGrantPlan}
      />

      <DeleteDrawer
        isOpen={Boolean(groupToRemove)}
        onClose={() => setGroupToRemove(null)}
        onConfirm={handleConfirmRemove}
        entityType={t('removePlanEntity')}
        entityName={groupToRemove?.name || ''}
        entitySubText={
          removeMax > 1
            ? t('instancesCount', { count: format.number(removeMax) })
            : groupToRemove?.representative.id
              ? `ID: ${groupToRemove.representative.id}`
              : undefined
        }
        entityContent={
          removeMax > 1 && groupToRemove ? (
            <div className="space-y-3">
              <h2 className="truncate text-[16px] font-semibold leading-snug text-fg-body">
                {groupToRemove.name}
              </h2>
              <div className="space-y-2.5">
                <label htmlFor="admin-remove-plan-qty" className="block text-xs font-medium text-fg-dim">
                  {t('removeQuantityLabel')}
                </label>
                <div className="flex h-11 w-full overflow-hidden rounded-lg border border-line-subtle bg-surface-4">
                  <button
                    type="button"
                    disabled={safeRemoveCount <= 1}
                    onClick={() => setRemoveCount((c) => Math.max(1, c - 1))}
                    className="flex w-11 items-center justify-center border-e border-line-subtle text-fg-subtle transition-colors hover:bg-surface-card hover:text-foreground disabled:opacity-30"
                  >
                    <Minus size={14} />
                  </button>
                  <input
                    id="admin-remove-plan-qty"
                    type="number"
                    min={1}
                    max={removeMax}
                    value={safeRemoveCount}
                    onChange={(e) => {
                      const val = Math.floor(Number(e.target.value));
                      setRemoveCount(Number.isFinite(val) ? Math.max(1, Math.min(removeMax, val)) : 1);
                    }}
                    className="min-w-0 flex-1 bg-transparent px-4 text-center text-[13px] font-medium text-foreground outline-none tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <button
                    type="button"
                    disabled={safeRemoveCount >= removeMax}
                    onClick={() => setRemoveCount((c) => Math.min(removeMax, c + 1))}
                    className="flex w-11 items-center justify-center border-s border-line-subtle text-fg-subtle transition-colors hover:bg-surface-card hover:text-foreground disabled:opacity-30"
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRemoveCount(1)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors tabular-nums ${
                      safeRemoveCount === 1
                        ? 'border-[#FF5722]/60 text-[#FF5722]'
                        : 'border-foreground/[0.08] text-fg-dim hover:border-foreground/20 hover:text-foreground'
                    }`}
                  >
                    1
                  </button>
                  <button
                    type="button"
                    onClick={() => setRemoveCount(removeMax)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors tabular-nums ${
                      safeRemoveCount === removeMax
                        ? 'border-[#FF5722]/60 text-[#FF5722]'
                        : 'border-foreground/[0.08] text-fg-dim hover:border-foreground/20 hover:text-foreground'
                    }`}
                  >
                    {t('allCountPreset', { count: format.number(removeMax) })}
                  </button>
                </div>
              </div>
            </div>
          ) : undefined
        }
        warningPoints={[
          safeRemoveCount > 1 ? t('removePlanWarning1') : t('removePlanInstanceWarning1'),
          t('removePlanWarning2'),
        ]}
        requireConfirmText={false}
      />
    </div>
  );
}
