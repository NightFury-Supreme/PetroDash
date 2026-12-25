'use client';

import React, { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Upload, Trash2, X } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { formatBytes } from '@/hooks/server/manage';
import { DRAWER_PRIMARY_BTN, DRAWER_SECONDARY_BTN } from './drawerTableStyles';
import { UploadQueueItemRow } from './UploadQueueItemRow';
import { useServerUpload } from './ServerUploadProvider';

export function ServerFileUploadDrawer() {
  const t = useTranslations('ServerManage');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const { items, drawerOpen, target, closeDrawer, enqueueFiles, pauseItem, resumeItem, cancelItem, removeItem, clearItems, cancelAll } = useServerUpload();

  const maxUploadBytes = target?.maxUploadBytes ?? null;
  const directory = target?.directory || '/';
  const doneCount = items.filter((i) => i.status === 'done').length;
  const failedCount = items.filter((i) => i.status === 'failed').length;
  const cancelledCount = items.filter((i) => i.status === 'cancelled').length;
  const activeCount = items.filter((i) => i.status === 'queued' || i.status === 'uploading' || i.status === 'paused').length;
  const finishedCount = items.length - activeCount;
  const allFinished = items.length > 0 && activeCount === 0;
  const allSucceeded = allFinished && failedCount === 0 && cancelledCount === 0;
  const totalBytes = items.reduce((sum, item) => sum + item.totalBytes, 0);
  const loadedBytes = items.reduce(
    (sum, item) => sum + (item.status === 'done' ? item.file.size : item.status === 'failed' || item.status === 'cancelled' ? item.totalBytes : item.loadedBytes),
    0
  );
  const overallPercent = totalBytes > 0 ? Math.min(100, Math.round((loadedBytes / totalBytes) * 100)) : 0;
  const overallBarTone = allSucceeded ? 'bg-emerald-500' : allFinished ? 'bg-amber-500' : 'bg-[#FF5722]';

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    else if (e.type === 'dragleave') setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.length) enqueueFiles(e.dataTransfer.files);
  };

  return (
    <Drawer
      isOpen={drawerOpen}
      onClose={closeDrawer}
      zIndex="z-[110]"
      title={t('files.uploadDrawerTitle')}
      subtitle={t('files.uploadDrawerSubtitle', { path: directory })}
      footer={
        <div className="w-full space-y-3">
          {items.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium leading-none text-foreground">
                  {t('files.uploadSummary', { done: doneCount, left: activeCount, total: items.length })}
                </span>
                <span className="shrink-0 font-mono tabular-nums leading-none text-fg-secondary">{overallPercent}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/[0.08]">
                <div style={{ width: `${overallPercent}%` }} className={`h-full transition-all duration-150 ${overallBarTone}`} />
              </div>
              <div className="font-mono text-[11px] text-fg-dim">
                {formatBytes(loadedBytes)} / {formatBytes(totalBytes)}
              </div>
            </div>
          )}

          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              {finishedCount > 0 && (
                <button
                  type="button"
                  onClick={clearItems}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-secondary transition-colors hover:text-foreground"
                >
                  <Trash2 size={13} />
                  {t('files.uploadClear')}
                </button>
              )}
              {activeCount > 0 && (
                <button
                  type="button"
                  onClick={cancelAll}
                  className="inline-flex h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 text-xs font-medium text-red-500 transition-colors hover:bg-red-500/20"
                >
                  <X size={13} />
                  {t('common.cancel')}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={closeDrawer}
              className={allSucceeded ? DRAWER_PRIMARY_BTN : DRAWER_SECONDARY_BTN}
            >
              {allSucceeded ? t('files.uploadStatusDone') : t('common.close')}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) enqueueFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 text-center cursor-pointer transition-all ${
            items.length === 0 ? 'min-h-[260px] py-12' : 'py-6'
          } ${
            dragActive ? 'border-[#FF5722] bg-[#FF5722]/5' : 'border-foreground/[0.1] bg-surface-2 hover:border-foreground/[0.2]'
          }`}
        >
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-foreground/[0.05] text-fg-dim">
            <Upload className="h-6 w-6" />
          </div>
          <p className="text-sm font-medium text-foreground">{t('files.uploadDropTitle')}</p>
          <p className="mt-1 text-xs text-fg-dim">
            {maxUploadBytes ? t('files.uploadMaxHint', { max: formatBytes(maxUploadBytes) }) : t('files.uploadDropMultipleHint')}
          </p>
        </div>

        {items.length > 0 && (
          <div className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
            {items.map((item) => (
              <UploadQueueItemRow
                key={item.id}
                item={item}
                onPause={pauseItem}
                onResume={resumeItem}
                onCancel={cancelItem}
                onRemove={removeItem}
              />
            ))}
          </div>
        )}
      </div>
    </Drawer>
  );
}
