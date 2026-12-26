'use client';

import { useTranslations } from 'next-intl';
import { CheckCircle2, AlertCircle, Clock, Loader2, Pause, Play, Ban, X } from 'lucide-react';
import { formatBytes } from '@/hooks/server/manage';

export type UploadItemStatus = 'queued' | 'uploading' | 'paused' | 'cancelled' | 'done' | 'failed';

export interface UploadQueueItem {
  id: string;
  file: File;
  status: UploadItemStatus;
  loadedBytes: number;
  totalBytes: number;
  percent: number;
  bytesPerSec: number;
  error: string | null;
}

interface UploadQueueItemRowProps {
  item: UploadQueueItem;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onCancel: (id: string) => void;
  onRemove: (id: string) => void;
}

export function UploadQueueItemRow({
  item,
  onPause,
  onResume,
  onCancel,
  onRemove,
}: UploadQueueItemRowProps) {
  const t = useTranslations('ServerManage');

  const statusLabel =
    item.status === 'done'
      ? t('files.uploadStatusDone')
      : item.status === 'failed'
      ? t('files.uploadStatusFailed')
      : item.status === 'paused'
      ? t('files.uploadStatusPaused')
      : item.status === 'cancelled'
      ? t('files.uploadStatusCancelled')
      : item.status === 'uploading'
      ? t('files.uploadStatusUploading')
      : t('files.uploadStatusQueued');

  const statusTone =
    item.status === 'done'
      ? 'text-emerald-500'
      : item.status === 'failed'
      ? 'text-red-500'
      : item.status === 'paused'
      ? 'text-amber-500'
      : item.status === 'cancelled'
      ? 'text-fg-dim'
      : item.status === 'uploading'
      ? 'text-[#FF5722]'
      : 'text-fg-dim';

  const barTone =
    item.status === 'done'
      ? 'bg-emerald-500'
      : item.status === 'failed'
      ? 'bg-red-500'
      : item.status === 'paused'
      ? 'bg-amber-500'
      : item.status === 'cancelled'
      ? 'bg-foreground/25'
      : 'bg-[#FF5722]';

  const canPause = item.status === 'uploading' || item.status === 'queued';
  const canResume = item.status === 'paused';
  const canCancel = item.status === 'uploading' || item.status === 'queued' || item.status === 'paused';
  const canRemove = item.status === 'done' || item.status === 'failed' || item.status === 'cancelled';

  return (
    <div className="space-y-2 py-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {item.status === 'done' && <CheckCircle2 size={15} className="shrink-0 text-emerald-500" />}
          {item.status === 'failed' && <AlertCircle size={15} className="shrink-0 text-red-500" />}
          {item.status === 'paused' && <Pause size={15} className="shrink-0 text-amber-500" />}
          {item.status === 'cancelled' && <Ban size={15} className="shrink-0 text-fg-dim" />}
          {item.status === 'uploading' && <Loader2 size={15} className="shrink-0 animate-spin text-[#FF5722]" />}
          {item.status === 'queued' && <Clock size={15} className="shrink-0 text-fg-dim" />}
          <span className="truncate font-mono text-xs text-foreground">{item.file.name}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className={`text-[10px] font-medium uppercase tracking-wider ${statusTone}`}>
            {statusLabel}
          </span>
          {canPause && (
            <button
              type="button"
              title={t('files.uploadPause')}
              aria-label={t('files.uploadPause')}
              onClick={() => onPause(item.id)}
              className="rounded border border-foreground/[0.08] bg-foreground/[0.03] p-1 text-fg-secondary transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
            >
              <Pause size={11} />
            </button>
          )}
          {canResume && (
            <button
              type="button"
              title={t('files.uploadResume')}
              aria-label={t('files.uploadResume')}
              onClick={() => onResume(item.id)}
              className="rounded border border-foreground/[0.08] bg-foreground/[0.03] p-1 text-[#FF5722] transition-colors hover:bg-[#FF5722]/10"
            >
              <Play size={11} />
            </button>
          )}
          {canCancel && (
            <button
              type="button"
              title={t('common.cancel')}
              aria-label={t('common.cancel')}
              onClick={() => onCancel(item.id)}
              className="rounded border border-red-500/25 bg-red-500/10 p-1 text-red-500 transition-colors hover:bg-red-500/20"
            >
              <X size={11} />
            </button>
          )}
          {canRemove && (
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              aria-label={t('common.close')}
              className="rounded p-1 text-fg-dim transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/[0.08]">
        <div
          style={{ width: `${item.status === 'failed' ? 100 : item.percent}%` }}
          className={`h-full transition-all duration-150 ${barTone}`}
        />
      </div>

      {item.status === 'failed' && item.error ? (
        <p className="text-[11px] text-red-500">{item.error}</p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-fg-dim">
          <span>
            {formatBytes(item.status === 'done' ? item.file.size : item.loadedBytes)} / {formatBytes(item.totalBytes)}
          </span>
          {item.status === 'uploading' && (
            <span>{formatBytes(item.bytesPerSec)}/s • {item.percent}%</span>
          )}
          {item.status === 'done' && <span>100%</span>}
        </div>
      )}
    </div>
  );
}
