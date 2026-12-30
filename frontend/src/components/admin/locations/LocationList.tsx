'use client';

import React from 'react';
import { Globe, Settings, Server, Trash, Crown, Coins } from 'lucide-react';
import { RowActionButton, SafeImage, EmptyState } from '@/components/ui';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { formatCoins } from '@/utils/billing';
import { resolveCdnUrl } from '@/utils/cdn';
import { useBillingConfig } from '@/hooks/billing';
import type { AdminLocation } from './types';

interface LocationListProps {
  locations: AdminLocation[];
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
}

interface LocationRowActionsProps {
  loc: AdminLocation;
  isInUse: boolean;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  editTitle: string;
  deleteTitle: string;
  className?: string;
}

function LocationRowActions({
  loc,
  isInUse,
  onEdit,
  onDelete,
  editTitle,
  deleteTitle,
  className = '',
}: LocationRowActionsProps) {
  return (
    <div className={`min-w-0 shrink-0 lg:text-end ${className}`}>
      <div className="flex justify-end gap-2">
        <RowActionButton
          variant="default"
          onClick={() => onEdit(loc.id)}
          title={editTitle}
        >
          <Settings size={15} />
        </RowActionButton>
        <RowActionButton
          variant="danger"
          onClick={(e) => {
            if (isInUse) {
              e.preventDefault();
              return;
            }
            onDelete(loc.id);
          }}
          disabled={isInUse}
          title={deleteTitle}
        >
          <Trash size={15} />
        </RowActionButton>
      </div>
    </div>
  );
}

export function LocationList({ locations, onEdit, onDelete }: LocationListProps) {
  const t = useTranslations('admin.locations');
  const tDashboard = useTranslations('Dashboard');
  const format = useFormatter();
  const locale = useLocale();
  const { isHourly } = useBillingConfig();
  const gridCols = isHourly
    ? 'lg:grid-cols-[2fr_120px_110px_80px_100px]'
    : 'lg:grid-cols-[2fr_120px_80px_100px]';

  if (!locations || locations.length === 0) {
    return <EmptyState icon={Globe} title={t('table.noLocationsFound')} />;
  }

  return (
    <div className="w-full">
      <div className={`hidden gap-4 lg:grid ${gridCols} border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-fg-faint`}>
        <span>{t('table.locationName')}</span>
        <span>{t('table.serverLimit')}</span>
        {isHourly && <span>{t('table.hourlyRate')}</span>}
        <span>{t('table.servers')}</span>
        <span className="text-end">{t('table.actions')}</span>
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
        {locations.map((loc) => {
          const serversCount = loc.serversCount ?? 0;
          const isInUse = serversCount > 0;
          const editTitle = t('table.editLocationTitle');
          const deleteTitle = isInUse ? t('table.cannotDeleteInUse') : t('table.deleteLocationTitle');

          return (
            <div
              key={loc.id}
              className={`group flex flex-col gap-3 px-4 py-4 sm:px-5 transition hover:bg-foreground/[0.015] lg:grid ${gridCols} lg:gap-4 lg:py-5 lg:items-center`}
            >
              <div className="flex items-start justify-between gap-3 lg:block lg:min-w-0">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <SafeImage
                    src={resolveCdnUrl(loc.flag)}
                    alt={loc.name}
                    className="w-6 h-6 rounded object-contain shrink-0"
                    fallback={<Globe size={16} className="text-fg-dim shrink-0" />}
                  />
                  <div className="flex flex-col min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="truncate max-w-full font-mono text-sm text-fg-body">{loc.name}</span>
                      {!isHourly && loc.allowedPlanNames && loc.allowedPlanNames.length > 0 && (
                        <div
                          title={`${t('table.requiresPlan')} ${loc.allowedPlanNames.join(', ')}`}
                          className="text-amber-600 dark:text-yellow-400 cursor-help drop-shadow-[0_0_8px_rgba(250,204,21,0.6)] shrink-0"
                        >
                          <Crown size={14} fill="currentColor" />
                        </div>
                      )}
                    </div>
                    {loc.latencyUrl && (
                      <p className="mt-0.5 truncate text-[11px] sm:text-xs text-fg-dim">{loc.latencyUrl}</p>
                    )}
                  </div>
                </div>

                <LocationRowActions
                  loc={loc}
                  isInUse={isInUse}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  editTitle={editTitle}
                  deleteTitle={deleteTitle}
                  className="lg:hidden"
                />
              </div>

              <div className={`ps-9 grid ${isHourly ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'} gap-x-4 gap-y-2.5 lg:contents`}>
                <div className="min-w-0 lg:text-start">
                  <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">
                    {t('table.serverLimit')}
                  </p>
                  <div className="flex items-center gap-1.5 font-normal text-fg-body text-sm">
                    <span className="tabular-nums truncate">
                      {!loc.serverLimit ? t('table.unlimited') : format.number(loc.serverLimit)}
                    </span>
                  </div>
                </div>

                {isHourly && (
                  <div className="min-w-0 lg:text-start">
                    <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">
                      {t('table.hourlyRate')}
                    </p>
                    <div className="flex items-center gap-1.5 text-sm text-fg-body">
                      <Coins size={13} strokeWidth={1.5} className="text-fg-dim shrink-0" />
                      <span className="tabular-nums truncate">
                        {Number(loc.hourlyRate || 0) > 0
                          ? `+${formatCoins(Number(loc.hourlyRate), locale)}/${tDashboard('billing.hrShort')}`
                          : `0/${tDashboard('billing.hrShort')}`}
                      </span>
                    </div>
                  </div>
                )}

                <div className="min-w-0 lg:text-start">
                  <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">
                    {t('table.servers')}
                  </p>
                  <div className="flex items-center gap-1.5 font-normal text-fg-body text-sm">
                    <Server size={14} strokeWidth={1.5} className="text-foreground shrink-0" />
                    <span className="truncate tabular-nums">{format.number(serversCount)}</span>
                  </div>
                </div>
              </div>

              <LocationRowActions
                loc={loc}
                isInUse={isInUse}
                onEdit={onEdit}
                onDelete={onDelete}
                editTitle={editTitle}
                deleteTitle={deleteTitle}
                className="hidden lg:block"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default LocationList;
