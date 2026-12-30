"use client";

import React from 'react';
import { CheckCircle, Download, Loader2, RotateCw, XCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { UpdateProgress } from './hooks/useUpdateSystem';
import { UpdateRow } from './UpdateSystemRow';
import {
  formatProgressVersion,
  getUpdateStatusDescription,
  getUpdateStatusTitle,
  getUpdateStepLabel,
} from './updateLabels';

interface UpdateProgressRowProps {
  update: UpdateProgress;
  fallbackVersion: string;
  hasUpdateAvailable: boolean;
  workerOnline: boolean;
  isApplying: boolean;
  isUpdateActive: boolean;
  onRetry: () => void;
}

export function UpdateProgressRow({
  update,
  fallbackVersion,
  hasUpdateAvailable,
  workerOnline,
  isApplying,
  isUpdateActive,
  onRetry,
}: UpdateProgressRowProps) {
  const t = useTranslations('AdminUpdates');
  const progressVersion = formatProgressVersion(update);

  const progressFooter = update.status === 'queued' || update.status === 'running' ? (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-xs text-fg-dim">
        <span>{getUpdateStepLabel(update.step, t)}</span>
        <span className="tabular-nums">{Math.max(0, Math.min(100, update.progress || 0))}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/[0.08]">
        <div
          className="h-full rounded-full bg-[#FF5722] transition-all duration-500"
          style={{ width: `${Math.max(4, Math.min(100, update.progress || 0))}%` }}
        />
      </div>
    </div>
  ) : undefined;

  return (
    <UpdateRow
      icon={
        update.status === 'completed'
          ? <CheckCircle className="text-emerald-600 dark:text-emerald-400" />
          : update.status === 'failed'
            ? <XCircle />
            : <Loader2 className="animate-spin text-[#FF5722]" />
      }
      label={getUpdateStatusTitle(update, t)}
      description={
        <>
          {getUpdateStatusDescription(update, fallbackVersion, t)}
          {update.status === 'failed' && update.error && (
            <span className="mt-1 block break-words text-xs text-red-600 dark:text-red-400">
              {update.error}
            </span>
          )}
        </>
      }
      tone={update.status === 'failed' ? 'danger' : 'default'}
      topRight={progressVersion ? <span className="font-mono text-xs sm:text-sm text-fg-secondary tabular-nums">{progressVersion}</span> : undefined}
      footer={progressFooter}
    >
      {update.status === 'completed' && (
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-surface-5 px-3 text-xs font-medium text-fg-secondary transition hover:bg-surface-card"
        >
          <RotateCw size={14} />
          {t('reloadPage')}
        </button>
      )}
      {update.status === 'failed' && hasUpdateAvailable && (
        <button
          type="button"
          onClick={onRetry}
          disabled={!workerOnline || isApplying || isUpdateActive}
          title={!workerOnline ? t('workerUnavailable') : undefined}
          className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#FF5722] px-3 text-xs font-medium text-white transition hover:bg-[#F4511E] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download size={14} />
          {t('tryAgain')}
        </button>
      )}
    </UpdateRow>
  );
}
