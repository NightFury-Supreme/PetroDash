'use client';

import React from 'react';
import { Egg, Server, Crown, Coins } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { StatusIndicator, SafeImage, EmptyState } from '@/components/ui';
import { formatCoins } from '@/utils/billing';
import { resolveCdnUrl } from '@/utils/cdn';
import { useBillingConfig } from '@/hooks/billing';
import type { AdminEgg } from './types';
import { EggRowActions } from './EggRowActions';

interface EggListProps {
  eggs: AdminEgg[];
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
}

export function EggList({ eggs, onEdit, onDelete }: EggListProps) {
  const t = useTranslations('admin.eggs');
  const tCommon = useTranslations('Common');
  const tDashboard = useTranslations('Dashboard');
  const format = useFormatter();
  const locale = useLocale();
  const { isHourly } = useBillingConfig();
  const gridCols = isHourly
    ? 'lg:grid-cols-[2fr_100px_100px_100px_80px_100px]'
    : 'lg:grid-cols-[2fr_100px_100px_80px_100px]';

  if (!eggs || eggs.length === 0) {
    return <EmptyState icon={Egg} title={t('noEggsFound')} />;
  }

  const groupedEggs = eggs.reduce((acc, egg) => {
    const categoryName = egg.categoryName || tCommon('uncategorized');
    if (!acc[categoryName]) acc[categoryName] = [];
    acc[categoryName].push(egg);
    return acc;
  }, {} as Record<string, AdminEgg[]>);

  const categories = Object.keys(groupedEggs).sort();

  return (
    <div className="w-full space-y-8 sm:space-y-10">
      {categories.map((category) => (
        <div key={category} className="w-full">
          <h2 className="mb-3 sm:mb-4 px-0 sm:px-2 text-lg sm:text-xl font-bold text-foreground tracking-tight">
            {category}
          </h2>

          <div className="w-full">
            <div className={`hidden gap-4 lg:grid ${gridCols} border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-fg-faint`}>
              <span>{t('eggName')}</span>
              <span>{t('nestId')}</span>
              <span>{t('eggId')}</span>
              {isHourly && <span>{t('hourlyRateShort')}</span>}
              <span>{t('servers')}</span>
              <span className="text-end">{t('actions')}</span>
            </div>

            <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
              {groupedEggs[category].map((egg) => (
                <div
                  key={egg.id}
                  className={`group flex flex-col gap-3 px-4 py-4 sm:px-5 transition hover:bg-foreground/[0.015] lg:grid ${gridCols} lg:gap-4 lg:py-5 lg:items-center`}
                >
                  <div className="flex items-start justify-between gap-3 lg:block lg:min-w-0">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <SafeImage
                        src={resolveCdnUrl(egg.icon)}
                        alt={egg.name}
                        className="w-6 h-6 rounded object-contain shrink-0"
                        fallback={<Egg size={16} className="text-fg-dim shrink-0" />}
                      />
                      <div className="flex flex-col min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="truncate max-w-full font-mono text-sm text-fg-body">
                            {egg.name}
                          </span>
                          {!isHourly && egg.allowedPlanNames && egg.allowedPlanNames.length > 0 && (
                            <div
                              title={`${t('requiresPlan')}: ${egg.allowedPlanNames.join(', ')}`}
                              className="text-amber-600 dark:text-yellow-400 cursor-help drop-shadow-[0_0_8px_rgba(250,204,21,0.6)] shrink-0"
                            >
                              <Crown size={14} fill="currentColor" />
                            </div>
                          )}
                          {egg.recommended && (
                            <StatusIndicator status="recommended" label={t('recommended')} size="sm" />
                          )}
                        </div>
                        {egg.description && (
                          <span className="truncate text-[11px] sm:text-[10px] text-fg-faint">
                            {egg.description}
                          </span>
                        )}
                      </div>
                    </div>

                    <EggRowActions
                      egg={egg}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      className="lg:hidden"
                    />
                  </div>

                  <div className={`ps-9 grid ${isHourly ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} gap-x-4 gap-y-2.5 lg:contents`}>
                    <div className="min-w-0">
                      <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">
                        {t('nestId')}
                      </p>
                      <span className="truncate text-sm font-mono text-fg-secondary tabular-nums">
                        {egg.pterodactylNestId}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">
                        {t('eggId')}
                      </p>
                      <span className="truncate text-sm font-mono text-fg-secondary tabular-nums">
                        {egg.pterodactylEggId}
                      </span>
                    </div>

                    {isHourly && (
                      <div className="min-w-0">
                        <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">
                          {t('hourlyRateShort')}
                        </p>
                        <div className="flex items-center gap-1.5 text-sm text-fg-body">
                          <Coins size={13} strokeWidth={1.5} className="text-fg-dim shrink-0" />
                          <span className="tabular-nums truncate">
                            {Number(egg.hourlyRate || 0) > 0
                              ? `+${formatCoins(Number(egg.hourlyRate), locale)}/${tDashboard('billing.hrShort')}`
                              : `0/${tDashboard('billing.hrShort')}`}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="min-w-0">
                      <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">
                        {t('servers')}
                      </p>
                      <div className="flex items-center gap-1.5 font-normal text-fg-body text-sm">
                        <Server size={14} strokeWidth={1.5} className="text-foreground shrink-0" />
                        <span className="truncate tabular-nums">
                          {format.number(egg.serversCount || 0)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <EggRowActions
                    egg={egg}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    className="hidden lg:block"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default EggList;
