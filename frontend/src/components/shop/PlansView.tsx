'use client';

import React from 'react';
import { useTranslations, useFormatter } from 'next-intl';
import { Crown, Package, Cpu, MemoryStick, HardDrive, Server } from 'lucide-react';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { EmptyState } from '@/components/ui/EmptyState';
import type { ShopPlan } from '@/hooks/shop';
import { PlanRow } from './PlanRow';
import { MySubscriptionsSection } from './MySubscriptionsSection';
import { getSubscriptionCycleKey } from './subscriptionUtils';

export interface PlansViewProps {
  plans: ShopPlan[];
  activePlans: unknown[];
  currency: string;
  showPricing?: boolean;
  subscriptionsEnabled?: boolean;
  onPurchasePlan: (plan: ShopPlan) => void;
}

function SectionTitle({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <p className="mt-0.5 text-xs text-fg-subtle">{description}</p>
    </div>
  );
}

interface ActivePlanResources {
  cpuPercent?: number;
  memoryMb?: number;
  diskMb?: number;
  serverLimit?: number;
}

interface ActivePlanEntry {
  planId?: ShopPlan | string;
  billingCycle?: string;
  isLifetime?: boolean;
  expiresAt?: string | null;
  resources?: ActivePlanResources | null;
}

const YOUR_PLAN_COLS = 'lg:grid-cols-[minmax(190px,1.3fr)_minmax(260px,1.8fr)_110px_150px_110px]';

export function PlansView({
  plans,
  activePlans,
  currency,
  showPricing = true,
  subscriptionsEnabled = false,
  onPurchasePlan,
}: PlansViewProps) {
  const t = useTranslations('Shop');
  const tCommon = useTranslations('Common');
  const format = useFormatter();

  const groups: Record<
    string,
    {
      name: string;
      label: string;
      cycle: string;
      isLifetime: boolean;
      count: number;
      expiresAt: string | null;
      cpu: number;
      memory: number;
      disk: number;
      servers: number;
    }
  > = {};

  for (const ap of activePlans as ActivePlanEntry[]) {
    const planObj = typeof ap?.planId === 'object' ? ap.planId : null;
    const name = planObj?.name || (typeof ap?.planId === 'string' ? ap.planId : t('plan'));
    const isLifetime = Boolean(ap?.isLifetime);
    const cycle = isLifetime ? 'lifetime' : (ap?.billingCycle || 'monthly');
    const label = isLifetime ? t('lifetimeBadge') : t(`subscription.${getSubscriptionCycleKey(cycle)}`);
    const key = `${name}__${cycle}`;
    if (!groups[key]) {
      groups[key] = {
        name,
        label,
        cycle,
        isLifetime,
        count: 0,
        expiresAt: ap?.expiresAt || null,
        cpu: 0,
        memory: 0,
        disk: 0,
        servers: 0,
      };
    }
    groups[key].count += 1;
    const src = ap?.resources;
    const fallback = planObj?.productContent;
    groups[key].cpu += Number(src?.cpuPercent ?? fallback?.recurrentResources?.cpuPercent ?? 0);
    groups[key].memory += Number(src?.memoryMb ?? fallback?.recurrentResources?.memoryMb ?? 0);
    groups[key].disk += Number(src?.diskMb ?? fallback?.recurrentResources?.diskMb ?? 0);
    groups[key].servers += Number(src?.serverLimit ?? fallback?.serverLimit ?? 0);
    if (ap?.expiresAt && (!groups[key].expiresAt || new Date(ap.expiresAt) > new Date(groups[key].expiresAt))) {
      groups[key].expiresAt = ap.expiresAt;
    }
  }
  const groupedPlans = Object.values(groups);

  const groupedAvailablePlans = plans.reduce((acc, plan) => {
    const rawCategory = plan.category;
    const categoryName =
      typeof rawCategory === 'string'
        ? rawCategory
        : rawCategory?.name || t('uncategorized');
    if (!acc[categoryName]) acc[categoryName] = [];
    acc[categoryName].push(plan);
    return acc;
  }, {} as Record<string, ShopPlan[]>);

  const availableCategories = Object.keys(groupedAvailablePlans).sort();

  return (
    <div className="w-full bg-background text-foreground">
      <div className="w-full">
        <section className="mt-2 lg:mt-8">
          <SectionTitle
            title={t('availablePlans')}
            description={
              plans.length === 1
                ? t('planAvailable', { count: plans.length })
                : t('plansAvailable', { count: plans.length })
            }
          />

          <div className="mt-5 space-y-8">
            {availableCategories.map((category) => (
              <div key={category} className="w-full">
                <h3 className="mb-3 px-1 text-xs font-semibold uppercase tracking-[0.1em] text-fg-dim">
                  {category}
                </h3>
                <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
                  {groupedAvailablePlans[category].map((plan) => (
                    <PlanRow
                      key={plan.id}
                      plan={plan}
                      currency={currency}
                      showPricing={showPricing}
                      onPurchase={() => onPurchasePlan(plan)}
                    />
                  ))}
                </div>
              </div>
            ))}
            {plans.length === 0 && (
              <div className="border-y border-foreground/[0.06]">
                <EmptyState icon={Package} title={t('noAvailablePlans')} />
              </div>
            )}
          </div>
        </section>

        <section className="mt-10">
          <SectionTitle
            title={t('yourPlan')}
            description={t('yourCurrentlyActiveSubscriptions')}
          />

          <div className="mt-4 w-full">
            {groupedPlans.length > 0 && (
              <div className={`hidden gap-4 lg:grid ${YOUR_PLAN_COLS} border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/30`}>
                <span>{t('plan')}</span>
                <span>{t('includedResources')}</span>
                <span>{t('quantity')}</span>
                <span>{t('subscription.periodEnd')}</span>
                <span className="text-end">{tCommon('status')}</span>
              </div>
            )}

            <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
              {groupedPlans.length === 0 ? (
                <EmptyState icon={Crown} title={t('noActivePlans')} />
              ) : (
                groupedPlans.map((g, i) => {
                  const hasResources = g.cpu > 0 || g.memory > 0 || g.disk > 0 || g.servers > 0;
                  const expiryText = !g.isLifetime && g.expiresAt
                    ? format.dateTime(new Date(g.expiresAt), { dateStyle: 'medium' })
                    : null;

                  return (
                    <div
                      key={i}
                      className={`flex flex-col gap-3 px-4 py-4 sm:px-5 transition-colors hover:bg-foreground/[0.015] lg:grid lg:gap-4 ${YOUR_PLAN_COLS} lg:items-center`}
                    >
                      <div className="flex items-start justify-between gap-3 lg:contents">
                        <div className="flex min-w-0 items-center gap-2.5 lg:gap-3">
                          <Crown size={15} className="shrink-0 text-fg-dim" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-foreground lg:text-fg-body">{g.name}</p>
                            <p className="mt-0.5 text-[11px] text-fg-subtle">
                              {g.isLifetime ? t('oneTimePayment') : t('recurringSubscription')}
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0 pt-0.5 lg:hidden">
                          <StatusIndicator status="success" label={g.label} />
                        </div>
                      </div>

                      <div className="min-w-0">
                        {hasResources ? (
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs tabular-nums text-fg-secondary">
                            {g.cpu > 0 && (
                              <span className="inline-flex items-center gap-1.5">
                                <Cpu size={12} className="text-fg-dim" />
                                {format.number(g.cpu)}%
                              </span>
                            )}
                            {g.memory > 0 && (
                              <span className="inline-flex items-center gap-1.5">
                                <MemoryStick size={12} className="text-fg-dim" />
                                {format.number(g.memory)} MB
                              </span>
                            )}
                            {g.disk > 0 && (
                              <span className="inline-flex items-center gap-1.5">
                                <HardDrive size={12} className="text-fg-dim" />
                                {format.number(g.disk)} MB
                              </span>
                            )}
                            {g.servers > 0 && (
                              <span className="inline-flex items-center gap-1.5">
                                <Server size={12} className="text-fg-dim" />
                                {format.number(g.servers)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-fg-faint">—</span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-4 pt-1 lg:contents lg:pt-0">
                        <div className="text-xs font-medium tabular-nums text-fg-secondary">
                          <p className="mb-0.5 text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint lg:hidden">{t('quantity')}</p>
                          ×{g.count}
                        </div>

                        <div className="text-xs tabular-nums text-fg-secondary">
                          <p className="mb-0.5 text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint lg:hidden">{t('subscription.periodEnd')}</p>
                          {g.isLifetime ? (
                            <span className="text-fg-subtle">{t('lifetimeAccess')}</span>
                          ) : expiryText ? (
                            <span>{expiryText}</span>
                          ) : (
                            <span className="text-fg-faint">—</span>
                          )}
                        </div>
                      </div>

                      <div className="hidden lg:flex items-center lg:justify-end">
                        <StatusIndicator status="success" label={g.label} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>

        <MySubscriptionsSection subscriptionsEnabled={subscriptionsEnabled} />
      </div>
    </div>
  );
}
