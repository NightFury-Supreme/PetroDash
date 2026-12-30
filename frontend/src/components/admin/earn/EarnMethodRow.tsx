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

interface EarnRowActionsProps {
  onEdit: () => void;
  onDelete?: () => void;
  editTitle: string;
  deleteTitle: string;
  className?: string;
}

function EarnRowActions({
  onEdit,
  onDelete,
  editTitle,
  deleteTitle,
  className = '',
}: EarnRowActionsProps) {
  return (
    <div className={`min-w-0 shrink-0 lg:text-end ${className}`}>
      <div className="flex justify-end gap-1.5">
        <RowActionButton
          variant="default"
          onClick={onEdit}
          title={editTitle}
        >
          <Settings size={15} />
        </RowActionButton>
        {onDelete && (
          <RowActionButton
            variant="danger"
            onClick={onDelete}
            title={deleteTitle}
          >
            <Trash2 size={15} />
          </RowActionButton>
        )}
      </div>
    </div>
  );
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
  limitLabel,
}: EarnMethodRowProps) {
  const t = useTranslations('admin.earn');
  const tCommon = useTranslations('Common');
  const editTitle = tCommon('configureMethod');
  const deleteTitle = tCommon('delete');

  return (
    <div
      className={`group flex flex-col gap-3 px-4 py-4 sm:px-5 transition hover:bg-foreground/[0.015] lg:grid ${cols} lg:gap-4 lg:items-center`}
    >
      <div className="flex items-start justify-between gap-3 lg:block lg:min-w-0">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {icon && (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <span className="block truncate text-sm font-medium text-fg-body">{methodName}</span>
            <span className="block truncate text-xs text-fg-dim mt-0.5">
              {methodSubtitle}
            </span>
          </div>
        </div>

        <EarnRowActions
          onEdit={onEdit}
          onDelete={onDelete}
          editTitle={editTitle}
          deleteTitle={deleteTitle}
          className="lg:hidden"
        />
      </div>

      <div className="min-w-0 hidden lg:block">
        <span className="block truncate text-xs text-fg-muted" title={description}>
          {description}
        </span>
      </div>

      <div className={`${icon ? 'ps-11' : ''} grid ${limitStr !== undefined ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'} gap-x-4 gap-y-2.5 lg:contents`}>
        <div className="min-w-0">
          <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">
            {t('table.reward')}
          </p>
          <span className="text-sm text-fg-secondary tabular-nums truncate block">{rewardStr}</span>
        </div>

        {limitStr !== undefined && (
          <div className="min-w-0">
            <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">
              {limitLabel || t('table.dailyLimit')}
            </p>
            <span className="text-sm text-fg-muted tabular-nums truncate block">{limitStr}</span>
          </div>
        )}

        <div className="min-w-0">
          <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint lg:hidden">
            {t('table.status')}
          </p>
          <StatusIndicator
            status={enabled ? 'active' : 'inactive'}
            label={enabled ? tCommon('enabled') : tCommon('disabled')}
            size="sm"
          />
        </div>
      </div>

      <EarnRowActions
        onEdit={onEdit}
        onDelete={onDelete}
        editTitle={editTitle}
        deleteTitle={deleteTitle}
        className="hidden lg:block"
      />
    </div>
  );
}
