'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowUp, Folder, Loader2 } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { parentServerPath, serverManageRequest } from '@/hooks/server/manage';
import type { ServerFileEntry, ServerManageMode } from '@/hooks/server/manage';
import {
  DRAWER_FOOTER_SECONDARY_BTN,
  DRAWER_INPUT,
  DRAWER_LABEL,
  DRAWER_PRIMARY_BTN,
  DRAWER_SECONDARY_BTN,
} from './drawerTableStyles';
import { FileDeletePreview } from './FileDeletePreview';
import { isInvalidMoveTarget, normalizeDirectoryPath } from './fileManagerUtils';

interface ServerFileMoveDrawerProps {
  isOpen: boolean;
  mode: ServerManageMode;
  serverId: string;
  sourceDir: string;
  items: ServerFileEntry[];
  busy: boolean;
  onClose: () => void;
  onMove: (targetDir: string) => Promise<void>;
}

function extractSortedDirs(entries: ServerFileEntry[] = []) {
  return entries
    .filter((e) => !e.isFile)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
}

export function ServerFileMoveDrawer({
  isOpen,
  mode,
  serverId,
  sourceDir,
  items,
  busy,
  onClose,
  onMove,
}: ServerFileMoveDrawerProps) {
  const t = useTranslations('ServerManage');
  const tBackendErrors = useTranslations('BackendErrors');
  const destinationId = useId();
  const [browseDir, setBrowseDir] = useState('/');
  const [pathInput, setPathInput] = useState('/');
  const [folders, setFolders] = useState<ServerFileEntry[]>([]);
  const [loading, setLoading] = useState(isOpen);
  const [loadError, setLoadError] = useState<string | null>(null);
  const openKey = isOpen ? `${mode}:${serverId}:${sourceDir}` : '';
  const [prevOpenKey, setPrevOpenKey] = useState(openKey);

  if (prevOpenKey !== openKey) {
    setPrevOpenKey(openKey);
    if (isOpen) {
      setLoading(true);
      setLoadError(null);
    }
  }

  const loadFolders = useCallback(async (dir: string) => {
    const clean = normalizeDirectoryPath(dir);
    setLoading(true);
    setLoadError(null);
    try {
      const res = await serverManageRequest<{ data: ServerFileEntry[] }>(
        mode,
        serverId,
        `/files/list?directory=${encodeURIComponent(clean)}`
      );
      setFolders(extractSortedDirs(res.data));
      setBrowseDir(clean);
      setPathInput(clean);
    } catch (err) {
      setFolders([]);
      setLoadError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setLoading(false);
    }
  }, [mode, serverId]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const clean = normalizeDirectoryPath(sourceDir);
    serverManageRequest<{ data: ServerFileEntry[] }>(
      mode,
      serverId,
      `/files/list?directory=${encodeURIComponent(clean)}`
    )
      .then((res) => {
        if (!active) return;
        setFolders(extractSortedDirs(res.data));
        setBrowseDir(clean);
        setPathInput(clean);
      })
      .catch((err) => {
        if (!active) return;
        setFolders([]);
        setLoadError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isOpen, mode, serverId, sourceDir]);

  const normalizedTarget = normalizeDirectoryPath(pathInput);
  const names = items.map((i) => i.name);
  const isInvalid = items.length === 0 || isInvalidMoveTarget(sourceDir, names, normalizedTarget);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy || isInvalid) return;
    await onMove(normalizedTarget);
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t('files.moveDrawerTitle')}
      subtitle={t('files.moveDrawerSubtitle')}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={onClose} className={DRAWER_FOOTER_SECONDARY_BTN}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={busy || isInvalid}
            onClick={() => void handleSubmit()}
            className={DRAWER_PRIMARY_BTN}
          >
            {busy && <Loader2 size={14} className="animate-spin shrink-0" />}
            {t('files.moveHere')}
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {items.length > 0 && (
          <div className="border-b border-foreground/[0.06] pb-4">
            <FileDeletePreview items={items} />
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadFolders(pathInput);
          }}
          className="space-y-1.5"
        >
          <label htmlFor={destinationId} className={DRAWER_LABEL}>{t('files.moveDestination')}</label>
          <div className="flex gap-2">
            <input
              id={destinationId}
              type="text"
              dir="ltr"
              value={pathInput}
              onChange={(e) => setPathInput(e.target.value)}
              placeholder={t('files.addressPlaceholder')}
              className={`${DRAWER_INPUT} min-w-0 flex-1 font-mono`}
            />
            <button type="submit" disabled={loading} className={`${DRAWER_SECONDARY_BTN} shrink-0 whitespace-nowrap`}>
              {t('files.goToPath')}
            </button>
          </div>
          {isInvalid && items.length > 0 && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">
              {t('files.moveInvalidTarget')}
            </p>
          )}
          {loadError && <p className="text-[11px] text-red-500">{tBackendErrors.has(loadError) ? tBackendErrors(loadError) : loadError}</p>}
        </form>

        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
          {browseDir !== '/' && (
            <button
              type="button"
              onClick={() => void loadFolders(parentServerPath(browseDir))}
              className="flex w-full items-center gap-2.5 px-2 py-3 text-start font-mono text-xs text-fg-dim transition-colors hover:bg-foreground/[0.03] hover:text-foreground"
            >
              <ArrowUp size={14} /> ..
            </button>
          )}
          {loading ? (
            <div className="flex justify-center py-8 text-fg-dim">
              <Loader2 size={18} className="animate-spin" />
            </div>
          ) : folders.length === 0 ? (
            <EmptyState icon={Folder} title={t('files.moveNoFolders')} className="py-10" />
          ) : (
            folders.map((folder) => {
              const nextPath = normalizeDirectoryPath(`${browseDir}/${folder.name}`);
              const blocked = isInvalidMoveTarget(sourceDir, names, nextPath);
              return (
                <button
                  key={folder.name}
                  type="button"
                  disabled={blocked}
                  onClick={() => void loadFolders(nextPath)}
                  className="flex w-full items-center gap-2.5 px-2 py-3 text-start font-mono text-xs text-foreground transition-colors hover:bg-foreground/[0.03] hover:text-[#FF5722] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Folder size={15} className="shrink-0 fill-[#FF5722]/20 text-[#FF5722]" />
                  <span className="truncate">{folder.name}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </Drawer>
  );
}
