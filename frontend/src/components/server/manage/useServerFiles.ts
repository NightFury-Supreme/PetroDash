'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useToast } from '@/components/ui/ToastProvider';
import { openSafeExternalUrl } from '@/utils/safeUrl';
import { joinServerPath, serverManageRequest, formatBytes } from '@/hooks/server/manage';
import type { ServerFileEntry, ServerManageMode } from '@/hooks/server/manage';
import { FileModalState } from './ServerFileActionDrawers';
import { MAX_EDITOR_FILE_BYTES, hasBinaryContent, isEditableFile } from './editorLanguages';
import { useServerUpload } from './ServerUploadProvider';
import { FileMenuPosition } from './FileActionMenu';
import {
  FileSortDirection,
  FileSortField,
  getRelativeMovePath,
  isInvalidMoveTarget,
  matchesFileSearch,
  sortFileEntries,
} from './fileManagerUtils';

interface UseServerFilesOptions {
  mode: ServerManageMode;
  serverId: string;
  canUpdate: boolean;
  canReadContent: boolean;
}

export function useServerFiles({ mode, serverId, canUpdate, canReadContent }: UseServerFilesOptions) {
  const t = useTranslations('ServerManage');
  const { showError, showSuccess } = useToast();
  const { openDrawer: openUploadDrawer, drawerOpen: uploadOpen, subscribeComplete } = useServerUpload();

  const [directory, setDirectory] = useState('/');
  const [entries, setEntries] = useState<ServerFileEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<FileSortField>('name');
  const [sortDir, setSortDir] = useState<FileSortDirection>('asc');
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [clipboard, setClipboard] = useState<{ sourceDir: string; names: string[] } | null>(null);
  const [rowMenu, setRowMenu] = useState<{ entry: ServerFileEntry; position: FileMenuPosition } | null>(null);
  const [editorFile, setEditorFile] = useState<{ path: string; content: string } | null>(null);
  const [modal, setModal] = useState<FileModalState>(null);
  const [renamingName, setRenamingName] = useState<string | null>(null);
  const [moving, setMoving] = useState<ServerFileEntry[] | null>(null);
  const [deleting, setDeleting] = useState<ServerFileEntry[] | null>(null);

  const folderLabel = t('files.typeFolder');
  const fileLabel = t('files.typeFile');

  const targetKey = `${mode}:${serverId}`;
  const [prevKey, setPrevKey] = useState(targetKey);
  if (prevKey !== targetKey) {
    setPrevKey(targetKey);
    setLoading(true);
    setRenamingName(null);
  }

  const loadDirectory = useCallback(async (dir: string, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await serverManageRequest<{ data: ServerFileEntry[] }>(mode, serverId, `/files/list?directory=${encodeURIComponent(dir)}`);
      setEntries(res.data || []);
      setDirectory(dir);
      if (!silent) {
        setSelected(new Set());
        setRenamingName(null);
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [mode, serverId, showError]);

  useEffect(() => {
    let active = true;
    serverManageRequest<{ data: ServerFileEntry[] }>(mode, serverId, `/files/list?directory=${encodeURIComponent('/')}`)
      .then((res) => { if (active) { setEntries(res.data || []); setDirectory('/'); setSelected(new Set()); } })
      .catch((err) => { if (active) showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mode, serverId, showError]);

  useEffect(() => subscribeComplete((doneTarget) => {
    if (doneTarget.mode === mode && doneTarget.serverId === serverId && doneTarget.directory === directory) {
      void loadDirectory(directory, true);
    }
  }), [directory, loadDirectory, mode, serverId, subscribeComplete]);

  const visibleEntries = useMemo(() => {
    const filtered = searchQuery.trim() ? entries.filter((e) => matchesFileSearch(e.name, searchQuery)) : entries;
    return sortFileEntries(filtered, sortField, sortDir, folderLabel, fileLabel);
  }, [entries, searchQuery, sortField, sortDir, folderLabel, fileLabel]);

  const selectedEntries = useMemo(() => visibleEntries.filter((e) => selected.has(e.name)), [visibleEntries, selected]);
  const canPaste = Boolean(clipboard && clipboard.names.length > 0 && !isInvalidMoveTarget(clipboard.sourceDir, clipboard.names, directory));

  const runAction = useCallback(async (fn: () => Promise<void>, successKey: string, clearSel = false) => {
    setBusy(true);
    try {
      await fn();
      showSuccess(t(successKey));
      setModal(null);
      if (clearSel) setSelected(new Set());
      await loadDirectory(directory, true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setBusy(false);
    }
  }, [directory, loadDirectory, showError, showSuccess, t]);

  const openEditor = useCallback(async (entry: ServerFileEntry) => {
    if (!canReadContent) { showError(t('errors.noPermissionDesc')); return; }
    if (!isEditableFile(entry)) {
      showError(t('files.editorNotText'));
      return;
    }
    if (entry.size > MAX_EDITOR_FILE_BYTES) {
      showError(t('files.editorTooLarge', { max: formatBytes(MAX_EDITOR_FILE_BYTES) }));
      return;
    }
    const filePath = joinServerPath(directory, entry.name);
    setBusy(true);
    try {
      const res = await serverManageRequest<{ content: string }>(mode, serverId, `/files/contents?file=${encodeURIComponent(filePath)}`);
      const text = res.content ?? '';
      if (hasBinaryContent(text)) { showError(t('files.editorNotText')); return; }
      setEditorFile({ path: filePath, content: text });
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setBusy(false);
    }
  }, [canReadContent, directory, mode, serverId, showError, t]);

  const navigate = useCallback((dir: string) => {
    setSearchQuery('');
    setRenamingName(null);
    void loadDirectory(dir);
  }, [loadDirectory]);

  const openEntry = useCallback((item: ServerFileEntry) => {
    if (item.isFile) void openEditor(item);
    else navigate(joinServerPath(directory, item.name));
  }, [directory, navigate, openEditor]);

  const startRename = useCallback((entry: ServerFileEntry) => {
    if (!canUpdate) return;
    setRenamingName(entry.name);
  }, [canUpdate]);

  const cancelRename = useCallback(() => setRenamingName(null), []);

  const submitRename = useCallback(async (from: string, to: string) => {
    const next = to.trim();
    if (!next || next === from) { setRenamingName(null); return; }
    setBusy(true);
    try {
      await serverManageRequest(mode, serverId, '/files/rename', {
        method: 'PUT',
        body: JSON.stringify({ root: directory, files: [{ from, to: next }] }),
      });
      showSuccess(t('files.renamed'));
      setRenamingName(null);
      await loadDirectory(directory, true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setBusy(false);
    }
  }, [directory, loadDirectory, mode, serverId, showError, showSuccess, t]);

  const handlePaste = useCallback(async () => {
    if (!clipboard || !canPaste) return;
    await runAction(async () => {
      await serverManageRequest(mode, serverId, '/files/rename', {
        method: 'PUT',
        body: JSON.stringify({
          root: '/',
          files: clipboard.names.map((name) => ({
            from: getRelativeMovePath(clipboard.sourceDir, name),
            to: getRelativeMovePath(directory, name),
          })),
        }),
      });
      setClipboard(null);
    }, 'files.moved', true);
  }, [canPaste, clipboard, directory, mode, runAction, serverId]);

  const handleDownload = useCallback(async (entry: ServerFileEntry) => {
    try {
      const res = await serverManageRequest<{ url: string }>(mode, serverId, `/files/download?file=${encodeURIComponent(joinServerPath(directory, entry.name))}`);
      if (res.url) openSafeExternalUrl(res.url);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    }
  }, [directory, mode, serverId, showError]);

  const toggleSort = useCallback((field: FileSortField) => {
    if (sortField === field) setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    else { setSortField(field); setSortDir('asc'); }
  }, [sortField]);

  const overlaysOpen = Boolean(editorFile || modal || renamingName || moving || deleting || rowMenu || uploadOpen);

  return {
    directory,
    loading,
    busy,
    searchQuery,
    setSearchQuery,
    sortField,
    setSortField,
    sortDir,
    setSortDir,
    selected,
    setSelected,
    clipboard,
    setClipboard,
    rowMenu,
    setRowMenu,
    editorFile,
    setEditorFile,
    modal,
    setModal,
    renamingName,
    moving,
    setMoving,
    deleting,
    setDeleting,
    folderLabel,
    fileLabel,
    visibleEntries,
    selectedEntries,
    canPaste,
    overlaysOpen,
    openUploadDrawer,
    loadDirectory,
    runAction,
    navigate,
    openEntry,
    startRename,
    cancelRename,
    submitRename,
    handlePaste,
    handleDownload,
    toggleSort,
    showError,
  };
}
