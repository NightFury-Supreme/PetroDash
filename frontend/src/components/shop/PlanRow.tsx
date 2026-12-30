'use client';

import React from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import {
  Check,
  Cpu,
  HardDrive,
  MemoryStick,
  Server,
  Crown,
  ArrowUpRight,
  Flame,
  Package,
  Clock,
} from 'lucide-react';
import type { ShopPlan } from '@/hooks/shop';

export interface PlanRowProps {
  plan: ShopPlan & {
    price?: number;
    currency?: string;
    strikeThroughPrice?: number;
    stock?: number;
    stockLeft?: number;
    availableUntil?: string;
    category?: string | { name?: string };
  };
  currency: string;
  showPricing?: boolean;
  onPurchase: () => void;
}

export function Resource({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="shrink-0 text-fg-dim">{icon}</span>
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-[0.08em] text-fg-faint">{label}</p>
        <p className="mt-0.5 truncate text-xs font-medium tabular-nums text-fg-body">{value}</p>
      </div>
    </div>
  );
}

export function PlanRow({ plan, currency, showPricing = true, onPurchase }: PlanRowProps) {
  const t = useTranslations('Shop');
  const format = useFormatter();
  const res = plan.productContent?.recurrentResources || {};
  const cpu = res.cpuPercent && res.cpuPercent > 0 ? `${format.number(res.cpuPercent)}%` : '0%';
  const memory = res.memoryMb && res.memoryMb > 0 ? `${format.number(res.memoryMb)} MB` : '0 MB';
  const disk = res.diskMb && res.diskMb > 0 ? `${format.number(res.diskMb)} MB` : '0 MB';
  const servers =
    plan.productContent?.serverLimit && plan.productContent.serverLimit > 0
      ? format.number(plan.productContent.serverLimit)
      : '0';
  const price = plan.pricePerMonth || plan.price;
  const planCurrency = plan.currency || currency;
  const billing = plan.lifetime ? t('oneTimePayment') : t('perMonth');
  const isOutOfStock = Boolean(plan.stock && plan.stock > 0 && plan.stockLeft === 0);

  return (
    <article className="group relative flex flex-col gap-4 py-5 transition-colors hover:bg-foreground/[0.015]">
      <div className="flex w-full flex-col gap-4 px-4 sm:gap-5 sm:px-5 xl:flex-row xl:items-center">
        <div className="flex min-w-0 items-start gap-3 xl:w-[230px] xl:shrink-0">
          <Crown size={16} className="mt-0.5 shrink-0 text-fg-dim" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-foreground">{plan.name}</h3>
              {plan.popular && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#FF5722]">
                  <Flame className="h-3 w-3" />
                  {t('popular')}
                </span>
              )}
            </div>
            <p className="mt-0.5 line-clamp-2 text-xs text-fg-subtle">
              {typeof plan.description === 'string'
                ? plan.description.replace(/<[^>]+>/g, ' ').trim()
                : plan.description}
            </p>
          </div>
        </div>

        <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4 xl:min-w-0">
          <Resource icon={<Cpu className="h-3.5 w-3.5" />} label={t('nameCpu')} value={cpu} />
          <Resource icon={<MemoryStick className="h-3.5 w-3.5" />} label={t('nameMemory')} value={memory} />
          <Resource icon={<HardDrive className="h-3.5 w-3.5" />} label={t('nameDisk')} value={disk} />
          <Resource icon={<Server className="h-3.5 w-3.5" />} label={t('nameServerSlots')} value={servers} />
        </div>

        <div className={`flex items-center ${showPricing ? 'justify-between' : 'justify-end'} gap-3 border-t border-foreground/[0.06] pt-4 sm:gap-6 sm:justify-end xl:border-s xl:border-t-0 xl:ps-6 xl:pt-0`}>
          {showPricing && (
            <div className="min-w-0 text-start xl:text-end">
              <p className="text-[10px] uppercase tracking-[0.08em] text-fg-faint">{t('price')}</p>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 xl:justify-end">
                {Boolean(plan.strikeThroughPrice && plan.strikeThroughPrice > 0) && (
                  <span className="text-xs tabular-nums text-fg-faint line-through">
                    {plan.strikeThroughPrice} {planCurrency}
                  </span>
                )}
                <span className="text-lg font-semibold tabular-nums tracking-tight text-foreground">
                  {price}
                </span>
                <span className="text-[10px] font-medium text-fg-dim">{planCurrency}</span>
              </div>
              <p className="text-[11px] text-fg-subtle">{billing}</p>
            </div>
          )}

          <button
            type="button"
            onClick={onPurchase}
            disabled={isOutOfStock}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-4 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]/40 ${
              isOutOfStock
                ? 'cursor-not-allowed border border-line bg-surface-4 text-fg-dim'
                : 'bg-[#FF5722] text-white hover:bg-[#E64D1F]'
            }`}
          >
            {isOutOfStock ? t('soldOut') : plan.lifetime ? t('purchase') : t('subscribe')}
            {!isOutOfStock && (
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            )}
          </button>
        </div>
      </div>

      <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-foreground/[0.06] px-4 pt-3 sm:gap-3 sm:px-5 sm:pt-3.5">
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-fg-subtle">
          {plan.lifetime && (
            <div className="flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-emerald-500" />
              <span>{t('lifetimeAccess')}</span>
            </div>
          )}
          {Boolean(plan.stock && plan.stock > 0) && (
            <div className="flex items-center gap-1.5">
              <Package
                className={`h-3.5 w-3.5 ${
                  plan.stockLeft === 0 ? 'text-red-500' : 'text-amber-500'
                }`}
              />
              <span>
                {plan.stockLeft === 0 ? (
                  <span className="font-medium text-red-500">{t('soldOut')}</span>
                ) : plan.stockLeft && plan.stockLeft <= 5 ? (
                  <span className="font-medium text-amber-500">
                    {plan.stockLeft} {t('stock')} {t('left')}
                  </span>
                ) : (
                  <span>{t('limitedStock')}</span>
                )}
              </span>
            </div>
          )}
          {plan.availableUntil && (
            <div className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-fg-dim" />
              <span>
                {t('ends')}{' '}
                {format.dateTime(new Date(plan.availableUntil), {
                  day: 'numeric',
                  month: 'short',
                })}
              </span>
            </div>
          )}
        </div>
        <span className="hidden text-[11px] text-fg-faint sm:block">
          {plan.lifetime ? t('oneTimePurchase') : t('recurringSubscription')}
        </span>
      </div>
    </article>
  );
}
