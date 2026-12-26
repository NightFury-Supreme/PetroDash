'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { formatBytes, uploadServerFile, ServerUploadError } from '@/hooks/server/manage';
import type { ServerManageMode } from '@/hooks/server/manage';
import type { UploadQueueItem } from './UploadQueueItemRow';
import { ServerFileUploadDrawer } from './ServerFileUploadDrawer';
import { FloatingUploadIndicator } from './FloatingUploadIndicator';

export interface UploadTarget {
  mode: ServerManageMode;
  serverId: string;
  directory: string;
  maxUploadBytes?: number | null;
}

export interface PersistentUploadItem extends UploadQueueItem {
  target: UploadTarget;
}

type UploadCompleteListener = (target: UploadTarget) => void;

interface ServerUploadContextValue {
  items: PersistentUploadItem[];
  drawerOpen: boolean;
  target: UploadTarget | null;
  openDrawer: (target?: UploadTarget) => void;
  closeDrawer: () => void;
  enqueueFiles: (files: FileList | File[], targetOverride?: UploadTarget) => void;
  pauseItem: (id: string) => void;
  resumeItem: (id: string) => void;
  cancelItem: (id: string) => void;
  removeItem: (id: string) => void;
  clearItems: () => void;
  cancelAll: () => void;
  subscribeComplete: (listener: UploadCompleteListener) => () => void;
}

const ServerUploadContext = createContext<ServerUploadContextValue | null>(null);

export function useServerUpload(): ServerUploadContextValue {
  const ctx = useContext(ServerUploadContext);
  if (!ctx) throw new Error('useServerUpload must be used within ServerUploadProvider');
  return ctx;
}

export function ServerUploadProvider({ children }: { children: React.ReactNode }) {
  const t = useTranslations('ServerManage');
  const tErrors = useTranslations('BackendErrors');
  const [items, setItems] = useState<PersistentUploadItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [target, setTarget] = useState<UploadTarget | null>(null);

  const itemsRef = useRef<PersistentUploadItem[]>([]);
  const runningRef = useRef(false);
  const abortsRef = useRef<Map<string, AbortController>>(new Map());
  const abortReasonsRef = useRef<Map<string, 'pause' | 'cancel'>>(new Map());
  const listenersRef = useRef<Set<UploadCompleteListener>>(new Set());

  const syncItems = useCallback((updater: (prev: PersistentUploadItem[]) => PersistentUploadItem[]) => {
    const next = updater(itemsRef.current);
    itemsRef.current = next;
    setItems(next);
  }, []);

  const resolveErrorText = useCallback((err: unknown, maxBytes: number | null): string => {
    if (err instanceof ServerUploadError) {
      if (err.code === 'ERR_FILE_TOO_LARGE_USE_SFTP') {
        const limit = err.maxUploadBytes ?? maxBytes;
        return limit ? t('files.uploadTooLarge', { max: formatBytes(limit) }) : tErrors('ERR_FILE_TOO_LARGE_USE_SFTP');
      }
      if (tErrors.has(err.code)) return tErrors(err.code);
      return err.message;
    }
    return err instanceof Error ? err.message : t('files.uploadFailed');
  }, [t, tErrors]);

  const notifyComplete = useCallback((doneTarget: UploadTarget) => {
    listenersRef.current.forEach((listener) => listener(doneTarget));
  }, []);

  const processQueue = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    try {
      while (true) {
        const nextItem = itemsRef.current.find((item) => item.status === 'queued');
        if (!nextItem) break;
        const limit = nextItem.target.maxUploadBytes ?? null;
        if (limit && nextItem.file.size > limit) {
          syncItems((prev) =>
            prev.map((item) =>
              item.id === nextItem.id
                ? { ...item, status: 'failed', error: t('files.uploadTooLarge', { max: formatBytes(limit) }) }
                : item
            )
          );
          continue;
        }
        const controller = new AbortController();
        abortsRef.current.set(nextItem.id, controller);
        abortReasonsRef.current.delete(nextItem.id);
        syncItems((prev) =>
          prev.map((item) => (item.id === nextItem.id ? { ...item, status: 'uploading', error: null } : item))
        );
        try {
          await uploadServerFile(
            nextItem.target.mode,
            nextItem.target.serverId,
            nextItem.target.directory,
            nextItem.file,
            (progress) => {
              syncItems((prev) =>
                prev.map((item) =>
                  item.id === nextItem.id
                    ? { ...item, loadedBytes: progress.loadedBytes, totalBytes: progress.totalBytes, percent: progress.percent, bytesPerSec: progress.bytesPerSec }
                    : item
                )
              );
            },
            controller.signal
          );
          syncItems((prev) =>
            prev.map((item) =>
              item.id === nextItem.id
                ? { ...item, status: 'done', loadedBytes: item.file.size, totalBytes: item.file.size, percent: 100, bytesPerSec: 0 }
                : item
            )
          );
          notifyComplete(nextItem.target);
        } catch (err) {
          const reason = abortReasonsRef.current.get(nextItem.id);
          abortReasonsRef.current.delete(nextItem.id);
          if (reason === 'pause') {
            syncItems((prev) =>
              prev.map((item) =>
                item.id === nextItem.id ? { ...item, status: 'paused', loadedBytes: 0, percent: 0, bytesPerSec: 0, error: null } : item
              )
            );
          } else if (reason === 'cancel' || (err instanceof ServerUploadError && err.code === 'ERR_UPLOAD_CANCELLED')) {
            syncItems((prev) =>
              prev.map((item) =>
                item.id === nextItem.id ? { ...item, status: 'cancelled', bytesPerSec: 0, error: null } : item
              )
            );
          } else {
            const message = resolveErrorText(err, limit);
            syncItems((prev) =>
              prev.map((item) =>
                item.id === nextItem.id ? { ...item, status: 'failed', bytesPerSec: 0, error: message } : item
              )
            );
          }
        } finally {
          abortsRef.current.delete(nextItem.id);
        }
      }
    } finally {
      runningRef.current = false;
    }
  }, [notifyComplete, resolveErrorText, syncItems, t]);

  const openDrawer = useCallback((nextTarget?: UploadTarget) => {
    if (nextTarget) setTarget(nextTarget);
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const enqueueFiles = useCallback((fileList: FileList | File[], targetOverride?: UploadTarget) => {
    const activeTarget = targetOverride || target;
    if (!activeTarget) return;
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    setTarget(activeTarget);
    const additions: PersistentUploadItem[] = incoming.map((file) => {
      const bytes = new Uint8Array(8);
      crypto.getRandomValues(bytes);
      const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      return {
        id: `${Date.now()}-${token}`,
        file,
        target: activeTarget,
        status: 'queued',
        loadedBytes: 0,
        totalBytes: file.size,
        percent: 0,
        bytesPerSec: 0,
        error: null,
      };
    });
    syncItems((prev) => [...prev, ...additions]);
    void processQueue();
  }, [processQueue, syncItems, target]);

  const pauseItem = useCallback((id: string) => {
    const controller = abortsRef.current.get(id);
    if (controller) {
      abortReasonsRef.current.set(id, 'pause');
      controller.abort();
      return;
    }
    syncItems((prev) => prev.map((item) => (item.id === id && item.status === 'queued' ? { ...item, status: 'paused' } : item)));
  }, [syncItems]);

  const resumeItem = useCallback((id: string) => {
    syncItems((prev) => prev.map((item) => (item.id === id && item.status === 'paused' ? { ...item, status: 'queued', loadedBytes: 0, percent: 0, error: null } : item)));
    void processQueue();
  }, [processQueue, syncItems]);

  const cancelItem = useCallback((id: string) => {
    const controller = abortsRef.current.get(id);
    if (controller) {
      abortReasonsRef.current.set(id, 'cancel');
      controller.abort();
      return;
    }
    syncItems((prev) =>
      prev.map((item) =>
        item.id === id && (item.status === 'queued' || item.status === 'paused')
          ? { ...item, status: 'cancelled', bytesPerSec: 0, error: null }
          : item
      )
    );
  }, [syncItems]);

  const removeItem = useCallback((id: string) => {
    syncItems((prev) => prev.filter((item) => item.id !== id));
  }, [syncItems]);

  const clearItems = useCallback(() => {
    syncItems((prev) => prev.filter((item) => item.status === 'uploading' || item.status === 'queued' || item.status === 'paused'));
  }, [syncItems]);

  const cancelAll = useCallback(() => {
    syncItems((prev) =>
      prev.map((item) =>
        item.status === 'queued' || item.status === 'paused' ? { ...item, status: 'cancelled', bytesPerSec: 0, error: null } : item
      )
    );
    abortsRef.current.forEach((controller, id) => {
      abortReasonsRef.current.set(id, 'cancel');
      controller.abort();
    });
  }, [syncItems]);

  const subscribeComplete = useCallback((listener: UploadCompleteListener) => {
    listenersRef.current.add(listener);
    return () => { listenersRef.current.delete(listener); };
  }, []);

  const hasActive = items.some((item) => item.status === 'uploading' || item.status === 'queued');

  useEffect(() => {
    if (!hasActive) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasActive]);

  return (
    <ServerUploadContext.Provider
      value={{ items, drawerOpen, target, openDrawer, closeDrawer, enqueueFiles, pauseItem, resumeItem, cancelItem, removeItem, clearItems, cancelAll, subscribeComplete }}
    >
      {children}
      <ServerFileUploadDrawer />
      <FloatingUploadIndicator />
    </ServerUploadContext.Provider>
  );
}
