import React, { useState, useRef, useEffect } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { Check, Plus, Loader2, Crown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCurrency } from "@/hooks/useCurrency";
import { AdminUserPlansSkeleton } from "@/components/skeletons/admin/user";
import { SelectDropdown, SelectDropdownOption, DeleteDrawer, EmptyState } from "@/components/ui";
import type { UserPlanItem } from "@/hooks/admin/users/types";
import { AdminUserPlanRow, GroupedPlan } from "./AdminUserPlanRow";

export interface StorePlanItem {
  id?: string;
  name?: string;
  pricePerMonth?: number;
  [key: string]: unknown;
}

interface PlansTabProps {
  plans: UserPlanItem[];
  allPlans: unknown[];
  userId?: string;
  onAddPlan: (planId: string, months?: number) => Promise<unknown>;
  onRemovePlan: (planId: string) => Promise<unknown>;
  onRemovePlanInstance: (instanceId: string) => Promise<unknown>;
  onRefresh: () => void;
  isPlansLoading?: boolean;
}

export function PlansTab({
  plans,
  allPlans,
  userId: _userId,
  onAddPlan,
  onRemovePlan,
  onRemovePlanInstance,
  onRefresh,
  isPlansLoading = false,
}: PlansTabProps) {
  const [newPlanId, setNewPlanId] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeActions, setActiveActions] = useState<Record<string, { type: 'add' | 'remove' | 'removeAll'; status: 'loading' | 'done' | null }>>({});
  const [planToRemove, setPlanToRemove] = useState<{ id: string; name: string } | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((id) => clearTimeout(id));
    };
  }, []);

  const scheduleActionClear = (planId: string, type: 'add' | 'remove' | 'removeAll') => {
    const timer = setTimeout(() => {
      setActionState(planId, type, null);
      timersRef.current = timersRef.current.filter((tId) => tId !== timer);
    }, 2000);
    timersRef.current.push(timer);
  };

  const t = useTranslations('admin.users');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const { showSuccess, showError } = useToast();
  const { formatPrice } = useCurrency();

  const setActionState = (planId: string, type: 'add' | 'remove' | 'removeAll', status: 'loading' | 'done' | null) => {
    setActiveActions(prev => {
      if (!status) {
        const next = { ...prev };
        delete next[planId];
        return next;
      }
      return { ...prev, [planId]: { type, status } };
    });
  };

  const typedPlans: StorePlanItem[] = (allPlans || []).map((item) => {
    if (item && typeof item === 'object') return item as StorePlanItem;
    return { id: String(item), name: String(item) };
  });

  const planOptions: SelectDropdownOption[] = typedPlans.map((p) => ({
    value: p.id || '',
    label: (
      <div className="flex items-center justify-between w-full">
        <span className="truncate font-medium">{p.name || p.id}</span>
        <div className="flex items-center gap-2 shrink-0 ms-3">
          <span className="text-xs text-foreground/50 font-mono">
            {formatPrice(p.pricePerMonth || 0)}{t('perMonth')}
          </span>
          {newPlanId === p.id && <Check size={14} className="text-[#FF5722] shrink-0" />}
        </div>
      </div>
    ),
  }));

  const addPlan = async () => {
    if (!newPlanId) return;
    setLoading(true);
    try {
      await onAddPlan(newPlanId, 1);
      showSuccess(t('planAddedSuccess'));
      setNewPlanId('');
      onRefresh();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '';
      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('error')));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmRemovePlan = async () => {
    if (!planToRemove) return;
    const planId = planToRemove.id;
    setActionState(planId, 'removeAll', 'loading');
    try {
      await onRemovePlan(planId);
      onRefresh();
      setActionState(planId, 'removeAll', 'done');
      scheduleActionClear(planId, 'removeAll');
    } catch (e: unknown) {
      setActionState(planId, 'removeAll', null);
      throw e;
    }
  };

  const quickAddPlan = async (pid: string) => {
    setActionState(pid, 'add', 'loading');
    try {
      await onAddPlan(pid, 1);
      onRefresh();
      setActionState(pid, 'add', 'done');
      scheduleActionClear(pid, 'add');
    } catch (e: unknown) {
      setActionState(pid, 'add', null);
      const msg = e instanceof Error ? e.message : '';
      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('error')));
    }
  };

  const handleRemovePlanInstance = async (planId: string, instanceId: string) => {
    setActionState(planId, 'remove', 'loading');
    try {
      await onRemovePlanInstance(instanceId);
      onRefresh();
      setActionState(planId, 'remove', 'done');
      scheduleActionClear(planId, 'remove');
    } catch (e: unknown) {
      setActionState(planId, 'remove', null);
      const msg = e instanceof Error ? e.message : '';
      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('error')));
    }
  };

  const groupedPlans: GroupedPlan[] = Object.values(
    (plans || []).reduce<Record<string, GroupedPlan>>((acc, p) => {
      const pId = (typeof p.planId === 'object' && p.planId?.id) ? p.planId.id : (p.id || '');
      const planName = (typeof p.planId === 'object' && p.planId?.name) ? p.planId.name : t('unknownPlan');
      if (!acc[pId]) {
        acc[pId] = {
          planId: pId,
          name: planName,
          instances: [],
        };
      }
      acc[pId].instances.push(p);
      return acc;
    }, {})
  );

  if (isPlansLoading && (!plans || plans.length === 0) && (!allPlans || allPlans.length === 0)) {
    return <AdminUserPlansSkeleton showHeader={true} />;
  }

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="text-lg font-semibold text-foreground">{t('activePlans')}</h3>
            <p className="mt-1 text-sm text-foreground/50">{t('activePlansDesc')}</p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <SelectDropdown
              value={newPlanId}
              onChange={setNewPlanId}
              options={planOptions}
              disabled={loading || allPlans.length === 0}
              placeholder={t('selectPlanToAdd')}
              className={`w-full sm:w-[260px] h-[42px] px-3.5 bg-foreground/[0.04] border ${
                newPlanId ? 'border-foreground/20 text-foreground' : 'border-foreground/[0.08] text-foreground/40'
              } hover:bg-surface-card hover:border-line-card hover:text-foreground transition-colors rounded-lg`}
              menuClassName="bg-surface-3 border border-line rounded-lg p-2 shadow-2xl max-h-[300px]"
              itemClassName="h-9 px-2.5 rounded-md text-xs text-fg-dim hover:bg-surface-card hover:text-fg-body"
              selectedItemClassName="h-9 px-2.5 rounded-md text-xs text-[#FF5722] bg-[#FF5722]/10 font-medium"
              renderSelected={(opt) => {
                if (!opt) {
                  return <span className="text-fg-dim text-sm font-normal">{t('selectPlanToAdd')}</span>;
                }
                const p = typedPlans.find((item) => item.id === opt.value);
                return (
                  <span className="truncate text-foreground text-sm font-medium flex items-center gap-2">
                    <span>{p ? p.name : opt.value}</span>
                    {p && (
                      <span className="text-fg-dim text-xs font-normal">
                        ({formatPrice(p.pricePerMonth || 0)}{t('perMonth')})
                      </span>
                    )}
                  </span>
                );
              }}
            />

            <button
              type="button"
              onClick={addPlan}
              disabled={loading || !newPlanId}
              className="flex h-[42px] shrink-0 items-center justify-center gap-2 rounded-lg bg-foreground/10 px-4 text-sm font-medium text-foreground transition-all hover:bg-foreground/20 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
              {t('addPlan')}
            </button>
          </div>
        </div>

        {groupedPlans.length === 0 ? (
          <EmptyState icon={Crown} title={t('noPlansAssigned')} />
        ) : (
          <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
            {groupedPlans.map((g) => (
              <AdminUserPlanRow
                key={g.planId}
                group={g}
                activeAction={activeActions[g.planId]}
                onRemoveInstance={handleRemovePlanInstance}
                onAddInstance={quickAddPlan}
                onRequestRemoveAll={setPlanToRemove}
              />
            ))}
          </div>
        )}
      </section>

      <DeleteDrawer
        isOpen={Boolean(planToRemove)}
        onClose={() => setPlanToRemove(null)}
        onConfirm={handleConfirmRemovePlan}
        entityType={t('removePlanEntity')}
        entityName={planToRemove?.name || ''}
        entitySubText={planToRemove?.id ? `ID: ${planToRemove.id}` : undefined}
        warningPoints={[
          t('removePlanWarning1'),
          t('removePlanWarning2'),
        ]}
        requireConfirmText={false}
      />
    </div>
  );
}
