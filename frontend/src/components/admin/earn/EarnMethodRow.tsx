'use client';

import React, { type ReactNode } from 'react';
import { Settings, Trash2 } from 'lucide-react';
import { RowActionButton } from '@/components/ui/RowActionButton';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { useTranslations } from 'next-intl';

export interface EarnMethodRowProps {
  methodName: string;
  methodSubtitle: string;
  description: string;
  rewardStr: string;
  limitStr?: string;
  enabled: boolean;
  cols: string;
  onEdit: () => void;
  onDelete?: () => void;
  icon?: ReactNode;
  methodLabel?: string;
  limitLabel?: string;
}

export function EarnMethodRow({
  methodName,
  methodSubtitle,
  description,
  rewardStr,
  limitStr,
  enabled,
  cols,
  onEdit,
  onDelete,
  icon,
  methodLabel,
  limitLabel,
}: EarnMethodRowProps) {
  const t = useTranslations('admin.earn');
  const tCommon = useTranslations('Common');

  return (
    <div
      className={`group grid grid-cols-1 gap-4 px-5 py-4 transition hover:bg-foreground/[0.015] ${cols} lg:items-center`}
    >
      <div className="min-w-0 flex items-center gap-3">
        {icon && (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <p className="mb-1 text-[9px] uppercase tracking-[0.13em] text-foreground/25 lg:hidden">
            {methodLabel || t('table.method')}
          </p>
          <span className="block truncate text-sm font-medium text-fg-body">{methodName}</span>
          <span className="block truncate text-xs text-fg-dim mt-0.5">
            {methodSubtitle}
          </span>
        </div>
      </div>

      <div className="min-w-0 hidden lg:block">
        <span className="block truncate text-xs text-fg-muted" title={description}>
          {description}
        </span>
      </div>

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-[0.13em] text-foreground/25 lg:hidden">
          {t('table.reward')}
        </p>
        <span className="text-sm text-fg-secondary tabular-nums">{rewardStr}</span>
      </div>

      {limitStr !== undefined && (
        <div className="min-w-0">
          <p className="mb-1 text-[9px] uppercase tracking-[0.13em] text-foreground/25 lg:hidden">
            {limitLabel || t('table.dailyLimit')}
          </p>
          <span className="text-sm text-fg-muted tabular-nums">{limitStr}</span>
        </div>
      )}

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-[0.13em] text-foreground/25 lg:hidden">
          {t('table.status')}
        </p>
        <StatusIndicator
          status={enabled ? 'active' : 'inactive'}
          label={enabled ? tCommon('enabled') : tCommon('disabled')}
          size="sm"
        />
      </div>

      <div className="min-w-0 lg:text-end mt-1 lg:mt-0">
        <div className="flex lg:justify-end gap-1.5">
          <RowActionButton
            variant="default"
            onClick={onEdit}
            title={tCommon('configureMethod')}
          >
            <Settings size={15} />
          </RowActionButton>
          {onDelete && (
            <RowActionButton
              variant="danger"
              onClick={onDelete}
              title={tCommon('delete')}
            >
              <Trash2 size={15} />
            </RowActionButton>
          )}
        </div>
      </div>
    </div>
  );
}
