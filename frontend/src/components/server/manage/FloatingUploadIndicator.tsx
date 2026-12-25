'use client';

import { useTranslations } from 'next-intl';
import { Loader2, CheckCircle2, AlertCircle, Pause, X } from 'lucide-react';
import { formatBytes } from '@/hooks/server/manage';
import { useServerUpload } from './ServerUploadProvider';

export function FloatingUploadIndicator() {
  const t = useTranslations('ServerManage');
  const { items, drawerOpen, openDrawer, clearItems } = useServerUpload();

  if (drawerOpen || items.length === 0) return null;

  const doneCount = items.filter((item) => item.status === 'done').length;
  const failedCount = items.filter((item) => item.status === 'failed').length;
  const cancelledCount = items.filter((item) => item.status === 'cancelled').length;
  const pausedCount = items.filter((item) => item.status === 'paused').length;
  const activeItem = items.find((item) => item.status === 'uploading');
  const pendingCount = items.filter((item) => item.status === 'queued' || item.status === 'uploading' || item.status === 'paused').length;
  const allFinished = pendingCount === 0;
  const allSucceeded = allFinished && failedCount === 0 && cancelledCount === 0;
  const totalBytes = items.reduce((sum, item) => sum + item.totalBytes, 0);
  const loadedBytes = items.reduce(
    (sum, item) => sum + (item.status === 'done' ? item.file.size : item.status === 'failed' || item.status === 'cancelled' ? item.totalBytes : item.loadedBytes),
    0
  );
  const overallPercent = totalBytes > 0 ? Math.min(100, Math.round((loadedBytes / totalBytes) * 100)) : 0;
  const remainingCount = Math.max(0, pendingCount);
  const barTone = allSucceeded ? 'bg-emerald-500' : allFinished ? 'bg-amber-500' : !activeItem && pausedCount > 0 ? 'bg-amber-500' : 'bg-[#FF5722]';
  const summaryText = t('files.uploadSummary', { done: doneCount, left: remainingCount, total: items.length });

  const statusTitle = allSucceeded
    ? t('files.uploadStatusDone')
    : allFinished
    ? t('files.uploadPartialDone', { done: doneCount, failed: failedCount + cancelledCount })
    : !activeItem && pausedCount > 0
    ? t('files.uploadStatusPaused')
    : t('files.uploadStatusUploading');

  const statusIcon = allSucceeded ? (
    <CheckCircle2 size={15} className="shrink-0 text-emerald-500" />
  ) : allFinished ? (
    <AlertCircle size={15} className="shrink-0 text-amber-500" />
  ) : !activeItem && pausedCount > 0 ? (
    <Pause size={15} className="shrink-0 text-amber-500" />
  ) : (
    <Loader2 size={15} className="shrink-0 animate-spin text-[#FF5722]" />
  );

  return (
    <div className="fixed bottom-0 end-6 z-[85] w-[320px] max-w-[calc(100vw-2rem)] rounded-t-xl border border-b-0 border-line-card bg-surface-3 px-3.5 pt-3 pb-2.5 shadow-2xl">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => openDrawer()}
          className="flex min-w-0 flex-1 items-center gap-2 text-start"
        >
          {statusIcon}
          <span className="min-w-0 flex-1 truncate text-xs font-medium leading-none text-foreground">
            {statusTitle}
          </span>
          <span className="shrink-0 font-mono text-xs tabular-nums leading-none text-fg-secondary">
            {overallPercent}%
          </span>
        </button>

        {allFinished && (
          <button
            type="button"
            onClick={clearItems}
            aria-label={t('common.close')}
            className="-me-1 flex h-5 w-5 shrink-0 items-center justify-center rounded text-fg-dim transition-colors hover:bg-foreground/10 hover:text-foreground"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => openDrawer()}
        className="mt-1.5 block w-full text-start"
      >
        <div className="truncate ps-[23px] font-mono text-[10px] leading-snug text-fg-dim">
          {activeItem ? `${summaryText} • ${formatBytes(activeItem.bytesPerSec)}/s` : summaryText}
        </div>
        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-foreground/[0.08]">
          <div style={{ width: `${allFinished ? 100 : overallPercent}%` }} className={`h-full transition-all duration-150 ${barTone}`} />
        </div>
      </button>
    </div>
  );
}
