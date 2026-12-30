"use client";

import React from "react";
import {
  Check,
  Clock,
  Cpu,
  Flame,
  HardDrive,
  MemoryStick,
  Package,
  Server,
  Crown,
  Settings,
} from "lucide-react";
import { RowActionButton, StatusIndicator } from "@/components/ui";
import { useFormatter, useTranslations } from "next-intl";

export interface Plan {
  id: string;
  name: string;
  description?: string;
  strikeThroughPrice: number;
  pricePerMonth: number;
  pricePerYear: number;
  visibility: "public" | "unlisted";
  enabled?: boolean;
  availableAt?: string;
  availableUntil?: string;
  stock: number;
  limitPerCustomer: number;
  category?: string | { id?: string; name?: string } | null;
  redirectionLink?: string;
  billingOptions: {
    renewable: boolean;
    nonRenewable: boolean;
    lifetime: boolean;
  };
  availableBillingCycles: string[];
  productContent: {
    recurrentResources: {
      cpuPercent: number;
      memoryMb: number;
      diskMb: number;
    };
    additionalAllocations: number;
    databases: number;
    backups: number;
    coins: number;
    serverLimit: number;
  };
  staffNotes: string;
  totalPurchases: number;
  currentUsers: number;
  popular: boolean;
  sortOrder: number;
  createdAt?: string;
}

export function AdminPlanRow({
  plan,
  currency,
  onManage,
}: {
  plan: Plan;
  currency: string;
  onManage: () => void;
}) {
  const t = useTranslations("Admin.plan");
  const format = useFormatter();
  const res = plan.productContent?.recurrentResources;
  const cpu = (res?.cpuPercent && res.cpuPercent > 0) ? `${format.number(res.cpuPercent)}%` : "0%";
  const memory = (res?.memoryMb && res.memoryMb > 0) ? `${format.number(res.memoryMb)} MB` : "0 MB";
  const disk = (res?.diskMb && res.diskMb > 0) ? `${format.number(res.diskMb)} MB` : "0 MB";
  const servers =
    (plan.productContent?.serverLimit && plan.productContent.serverLimit > 0)
      ? `${format.number(plan.productContent.serverLimit)}`
      : "0";
  const price = format.number(plan.pricePerMonth);
  const isLifetime = plan.billingOptions?.lifetime;
  const billing = isLifetime ? t('oneTimePayment') : t('perMonth');
  const isEnabled = plan.enabled !== false;
  const [renderedAt] = React.useState(() => Date.now());
  const isExpired = plan.availableUntil && new Date(plan.availableUntil).getTime() < renderedAt;

  return (
    <article className={`group relative flex flex-col gap-4 sm:gap-5 ${plan.popular ? 'pt-8 pb-5 sm:py-5' : 'py-5'} transition hover:bg-foreground/[0.015]`}>
      {plan.popular && (
        <div className="absolute end-0 top-0 z-10 flex items-center justify-center rounded-es border-b border-s border-[#FF5722]/30 bg-[#FF5722]/10 px-3 py-1 shadow-sm backdrop-blur-md">
          <span className="flex items-center gap-1 text-[9px] font-bold tracking-wider text-[#FF5722]">
            <Flame className="h-3 w-3" />
            {t('popularUpper')}
          </span>
        </div>
      )}

      <div className="flex w-full flex-col gap-4 sm:gap-6 px-4 sm:px-5 xl:flex-row xl:items-center">
        <div className="flex min-w-0 items-center gap-3 xl:w-[210px] xl:shrink-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center">
            <Crown className="h-5 w-5 text-amber-600 dark:text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.6)]" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-medium text-foreground/80 break-words">{plan.name}</h2>
              {plan.visibility !== "public" && (
                <span className="text-[9px] font-bold tracking-wider text-fg-muted border border-fg-muted/30 bg-fg-muted/10 px-1.5 py-0.5 rounded-sm">
                  {t('unlistedUpper')}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-fg-dim truncate">
              {typeof plan.description === "string"
                ? plan.description.replace(/<[^>]+>/g, " ").trim()
                : plan.description}
            </p>
          </div>
        </div>

        <div className="grid flex-1 grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-4 xl:min-w-0">
          <Resource icon={<Cpu className="h-3.5 w-3.5 text-foreground" strokeWidth={1.5} />} label={t('cpu')} value={cpu} />
          <Resource icon={<MemoryStick className="h-3.5 w-3.5 text-foreground" strokeWidth={1.5} />} label={t('memory')} value={memory} />
          <Resource icon={<HardDrive className="h-3.5 w-3.5 text-foreground" strokeWidth={1.5} />} label={t('disk')} value={disk} />
          <Resource icon={<Server className="h-3.5 w-3.5 text-foreground" strokeWidth={1.5} />} label={t('servers')} value={servers} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 sm:gap-6 border-t border-foreground/[0.06] pt-4 sm:pt-5 sm:justify-end xl:border-s xl:border-t-0 xl:ps-7 xl:pt-0">
          <div className="min-w-0 text-start">
            <p className="text-[9px] uppercase tracking-[0.13em] text-fg-faint">{t('price')}</p>
            <div className="mt-0.5 flex flex-wrap items-baseline">
              {plan.strikeThroughPrice > 0 && (
                <span className="text-xs text-fg-faint line-through me-1 tabular-nums">
                  {format.number(plan.strikeThroughPrice)} {currency}
                </span>
              )}
              <span className="text-lg font-normal tracking-tight text-foreground/90 tabular-nums">{price}</span>
              <span className="ms-1 text-[10px] text-fg-dim">{currency}</span>
            </div>
            <p className="text-[10px] text-fg-dim">{billing}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <StatusIndicator
              status={isExpired ? 'expired' : isEnabled ? 'enabled' : 'disabled'}
              label={isExpired ? t('expired') : isEnabled ? t('enabled') : t('disabled')}
              size="sm"
              className="uppercase tracking-wide"
            />
            <RowActionButton
              variant="default"
              onClick={onManage}
              title={t('managePlan')}
            >
              <Settings size={15} />
            </RowActionButton>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 border-t border-foreground/[0.06] px-4 sm:px-5 pt-3.5 sm:pt-4 w-full">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {isLifetime && (
            <div className="flex items-center gap-1.5">
              <Check className="h-3 w-3 text-emerald-500" />
              <span className="text-[11px] text-fg-dim whitespace-nowrap">{t('lifetimeAccess')}</span>
            </div>
          )}
          {plan.stock > 0 && (
            <div className="flex items-center gap-1.5">
              <Package className="h-3 w-3 text-orange-600 dark:text-orange-400" />
              <span className="text-[11px] text-fg-dim whitespace-nowrap">{t('limitedStock')}</span>
            </div>
          )}
          {plan.availableUntil && (
            <div className="flex items-center gap-1.5">
              <Clock className="h-3 w-3 text-blue-600 dark:text-blue-400" />
              <span className="text-[11px] text-fg-dim whitespace-nowrap">
                {t('ends')}{" "}
                {format.dateTime(new Date(plan.availableUntil), {
                  day: "numeric",
                  month: "short",
                })}
              </span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-fg-dim tabular-nums">
              {format.number(plan.currentUsers)} {t('users')} · {plan.stock === -1 ? "∞" : format.number(plan.stock)} {t('stock')} · {format.number(plan.totalPurchases)} {t('purchases')}
            </span>
          </div>
        </div>
        <span className="text-[11px] text-fg-faint shrink-0 ms-4 hidden sm:block whitespace-nowrap">
          {isLifetime ? t('oneTimePurchase') : t('recurringSubscription')}
        </span>
      </div>
    </article>
  );
}

function Resource({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center text-foreground/40">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-[9px] uppercase tracking-[0.13em] text-foreground/20">{label}</p>
        <p className="mt-0.5 truncate text-xs font-normal text-foreground/70">{value}</p>
      </div>
    </div>
  );
}
