'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { FolderOpen, ArrowUp, Loader2, ChevronUp, ChevronDown } from 'lucide-react';
import { DeleteDrawer } from '@/components/ui/DeleteDrawer';
import { useToast } from '@/components/ui/ToastProvider';
import { joinServerPath, parentServerPath, serverManageRequest, formatBytes } from '@/hooks/server/manage';
import type { ServerAccess, ServerFileEntry, ServerManageMode } from '@/hooks/server/manage';
import { hasServerPermission } from './subuserPermissions';
import { ServerFileEditorDrawer } from './ServerFileEditorDrawer';
import { MAX_EDITOR_FILE_BYTES, hasBinaryContent, isEditableFile } from './editorLanguages';
import { ServerFileActionDrawers, FileModalState } from './ServerFileActionDrawers';
import { ServerFileMoveDrawer } from './ServerFileMoveDrawer';
import { useServerUpload } from './ServerUploadProvider';
import { ServerFilesToolbar } from './ServerFilesToolbar';
import { ServerFileRow, FileTypeIcon } from './ServerFileRow';
import { FileDeletePreview } from './FileDeletePreview';
import { FileActionMenu, FileMenuPosition } from './FileActionMenu';
import { buildFileRowMenuItems } from './fileRowMenu';
import { useFileSelection } from './useFileSelection';
import {
  FileSortDirection,
  FileSortField,
  formatRelativeTime,
  getFileTypeLabel,
  getRelativeMovePath,
  isInvalidMoveTarget,
  matchesFileSearch,
  sortFileEntries,
} from './fileManagerUtils';

interface ServerFilesTabProps {
  mode: ServerManageMode;
  serverId: string;
  access?: ServerAccess;
  actionsDisabled: boolean;
  maxUploadBytes?: number | null;
}

const GRID_COLS = 'md:grid-cols-[minmax(0,2.2fr)_116px_132px_96px_44px]';

export function ServerFilesTab({ mode, serverId, access, actionsDisabled, maxUploadBytes }: ServerFilesTabProps) {
  const canCreate = !actionsDisabled && hasServerPermission(access, 'file.create');
  const canUpdate = !actionsDisabled && hasServerPermission(access, 'file.update');
  const canDelete = !actionsDisabled && hasServerPermission(access, 'file.delete');
  const canArchive = !actionsDisabled && hasServerPermission(access, 'file.archive');
  const canReadContent = hasServerPermission(access, 'file.read-content');
  const t = useTranslations('ServerManage');
  const format = useFormatter();
  const locale = useLocale();
  const { showError, showSuccess } = useToast();
  const [directory, setDirectory] = useState('/');
  const [entries, setEntries] = useState<ServerFileEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const { openDrawer: openUploadDrawer, drawerOpen: uploadOpen, subscribeComplete } = useServerUpload();
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<FileSortField>('name');
  const [sortDir, setSortDir] = useState<FileSortDirection>('asc');
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [clipboard, setClipboard] = useState<{ sourceDir: string; names: string[] } | null>(null);
  const [rowMenu, setRowMenu] = useState<{ entry: ServerFileEntry; position: FileMenuPosition } | null>(null);
  const [editorFile, setEditorFile] = useState<{ path: string; content: string } | null>(null);
  const [modal, setModal] = useState<FileModalState>(null);
  const [moving, setMoving] = useState<ServerFileEntry[] | null>(null);
  const [deleting, setDeleting] = useState<ServerFileEntry[] | null>(null);

  const folderLabel = t('files.typeFolder');
  const fileLabel = t('files.typeFile');

  const loadDirectory = useCallback(async (dir: string, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await serverManageRequest<{ data: ServerFileEntry[] }>(mode, serverId, `/files/list?directory=${encodeURIComponent(dir)}`);
      setEntries(res.data || []);
      setDirectory(dir);
      if (!silent) setSelected(new Set());
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [mode, serverId, showError]);

  useEffect(() => { void loadDirectory('/'); }, [loadDirectory]);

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
    } catch (err) { showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED'); }
    finally { setBusy(false); }
  }, [directory, mode, serverId, showError, t]);

  const navigate = useCallback((dir: string) => { setSearchQuery(''); void loadDirectory(dir); }, [loadDirectory]);
  const openEntry = useCallback((item: ServerFileEntry) => { if (item.isFile) void openEditor(item); else navigate(joinServerPath(directory, item.name)); }, [directory, navigate, openEditor]);

  const handlePaste = useCallback(async () => {
    if (!clipboard || !canPaste) return;
    await runAction(async () => {
      await serverManageRequest(mode, serverId, '/files/rename', {
        method: 'PUT',
        body: JSON.stringify({ root: '/', files: clipboard.names.map((name) => ({ from: getRelativeMovePath(clipboard.sourceDir, name), to: getRelativeMovePath(directory, name) })) }),
      });
      setClipboard(null);
    }, 'files.moved', true);
  }, [canPaste, clipboard, directory, mode, runAction, serverId]);

  const overlaysOpen = Boolean(editorFile || modal || moving || deleting || rowMenu || uploadOpen);
  const { selectRow, clearSelection, selectSingle } = useFileSelection({
    visibleEntries,
    selectedEntries,
    selected,
    disabled: overlaysOpen,
    actionsDisabled,
    canPaste: canPaste && canUpdate,
    onSetSelected: setSelected,
    onCut: () => { if (canUpdate) setClipboard({ sourceDir: directory, names: selectedEntries.map((item) => item.name) }); },
    onPaste: () => { if (canUpdate) void handlePaste(); },
    onDelete: () => { if (canDelete) setDeleting(selectedEntries); },
    onRename: (entry) => { if (canUpdate) setModal({ kind: 'rename', name: entry.name }); },
    onOpen: openEntry,
  });

  const handleDownload = async (entry: ServerFileEntry) => {
    try {
      const res = await serverManageRequest<{ url: string }>(mode, serverId, `/files/download?file=${encodeURIComponent(joinServerPath(directory, entry.name))}`);
      if (res.url) window.open(res.url, '_blank', 'noopener,noreferrer');
    } catch (err) { showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED'); }
  };

  const toggleSort = (field: FileSortField) => {
    if (sortField === field) setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    else { setSortField(field); setSortDir('asc'); }
  };

  const formatFullDate = (raw: string | null) => {
    if (!raw) return '—';
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? '—' : format.dateTime(d, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const renderSortIcon = (field: FileSortField) => sortField === field ? (sortDir === 'asc' ? <ChevronUp size={11} /> : <ChevronDown size={11} />) : null;

  const activeTargets = rowMenu && selected.has(rowMenu.entry.name) && selectedEntries.length > 1 ? selectedEntries : rowMenu ? [rowMenu.entry] : [];
  const rowMenuItems = rowMenu
    ? buildFileRowMenuItems({
        entry: rowMenu.entry, selectedCount: activeTargets.length, canPaste, actionsDisabled,
        canReadContent, canCreate, canUpdate, canDelete, canArchive,
        t: (key) => t(key), onOpen: openEntry, onDownload: (item) => void handleDownload(item),
        onMove: () => setMoving(activeTargets),
        onCut: () => setClipboard({ sourceDir: directory, names: activeTargets.map((i) => i.name) }),
        onPaste: () => void handlePaste(),
        onCopy: (item) => void runAction(() => serverManageRequest(mode, serverId, '/files/copy', { method: 'POST', body: JSON.stringify({ location: joinServerPath(directory, item.name) }) }), 'files.copiedFile'),
        onRename: (item) => setModal({ kind: 'rename', name: item.name }),
        onChmod: (item) => setModal({ kind: 'chmod', name: item.name, mode: item.modeBits }),
        onToggleArchive: (item, extract) => void runAction(() => serverManageRequest(mode, serverId, extract ? '/files/decompress' : '/files/compress', { method: 'POST', body: JSON.stringify(extract ? { root: directory, file: item.name } : { root: directory, files: [item.name] }) }), extract ? 'files.decompressed' : 'files.compressed'),
        onCompressSelected: () => void runAction(() => serverManageRequest(mode, serverId, '/files/compress', { method: 'POST', body: JSON.stringify({ root: directory, files: activeTargets.map((i) => i.name) }) }), 'files.compressed', true),
        onDelete: () => setDeleting(activeTargets), onClearSelection: clearSelection,
      })
    : [];

  return (
    <div className="w-full font-sans" onClick={clearSelection}>
      <div onClick={(e) => e.stopPropagation()}>
        <ServerFilesToolbar directory={directory} loading={loading} actionsDisabled={actionsDisabled} canCreate={canCreate} canUpdate={canUpdate} shortcutsDisabled={overlaysOpen} maxUploadBytes={maxUploadBytes} searchQuery={searchQuery} sortField={sortField} sortDir={sortDir} clipboardCount={clipboard?.names.length || 0} canPaste={canPaste} onSearchChange={setSearchQuery} onSortChange={(field, dir) => { setSortField(field); setSortDir(dir); }} onNavigate={navigate} onOpenModal={setModal} onOpenUpload={() => openUploadDrawer({ mode, serverId, directory, maxUploadBytes })} onRefresh={() => void loadDirectory(directory)} onPasteHere={() => void handlePaste()} onClearClipboard={() => setClipboard(null)} />
      </div>

      <div className={`hidden md:grid ${GRID_COLS} gap-4 px-4 pb-2.5 border-b border-foreground/[0.06] text-[9px] uppercase tracking-[0.13em] text-foreground/40`}>
        <button type="button" onClick={(e) => { e.stopPropagation(); toggleSort('name'); }} className="flex items-center gap-1 uppercase hover:text-foreground"><span>{t('files.colName')}</span>{renderSortIcon('name')}</button>
        <button type="button" onClick={(e) => { e.stopPropagation(); toggleSort('modified'); }} className="flex items-center gap-1 uppercase hover:text-foreground"><span>{t('files.colModified')}</span>{renderSortIcon('modified')}</button>
        <button type="button" onClick={(e) => { e.stopPropagation(); toggleSort('type'); }} className="flex items-center gap-1 uppercase hover:text-foreground"><span>{t('files.colType')}</span>{renderSortIcon('type')}</button>
        <button type="button" onClick={(e) => { e.stopPropagation(); toggleSort('size'); }} className="flex items-center justify-end gap-1 uppercase hover:text-foreground"><span>{t('files.colSize')}</span>{renderSortIcon('size')}</button>
        <span />
      </div>

      <div className="space-y-0.5 pt-1">
        {directory !== '/' && (
          <div className="px-4 py-2 rounded-md transition hover:bg-foreground/[0.03]">
            <button type="button" onClick={(e) => { e.stopPropagation(); navigate(parentServerPath(directory)); }} className="flex items-center gap-2.5 font-mono text-xs text-fg-dim hover:text-foreground"><ArrowUp size={13} /> ..</button>
          </div>
        )}
        {loading ? (
          <div className="flex justify-center py-16 text-foreground/40"><Loader2 size={20} className="animate-spin" /></div>
        ) : visibleEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-foreground/40">
            <FolderOpen size={24} className="opacity-50" />
            <p className="text-xs">{searchQuery.trim() ? t('files.noMatches') : t('files.empty')}</p>
          </div>
        ) : (
          visibleEntries.map((entry, idx) => (
            <ServerFileRow
              key={entry.name}
              entry={entry}
              index={idx}
              gridCols={GRID_COLS}
              relativeDate={formatRelativeTime(entry.modifiedAt, locale)}
              fullDate={formatFullDate(entry.modifiedAt)}
              typeLabel={getFileTypeLabel(entry, folderLabel, fileLabel)}
              selected={selected.has(entry.name)}
              isCut={Boolean(clipboard && clipboard.sourceDir === directory && clipboard.names.includes(entry.name))}
              onSelect={selectRow}
              onOpen={openEntry}
              onOpenMenu={(item, anchorRect) => {
                if (!selected.has(item.name)) selectSingle(item.name, idx);
                setRowMenu({ entry: item, position: { anchorRect, align: 'end' } });
              }}
              onContextMenu={(item, point) => {
                if (!selected.has(item.name)) selectSingle(item.name, idx);
                setRowMenu({ entry: item, position: { point } });
              }}
            />
          ))
        )}
      </div>

      {selectedEntries.length > 0 && (
        <div className="mt-2 px-4 pt-2 border-t border-foreground/[0.06] text-[11px] text-fg-dim">
          {t('files.selectedCount', { count: selectedEntries.length })}
        </div>
      )}

      <FileActionMenu open={Boolean(rowMenu)} position={rowMenu?.position || null} items={rowMenuItems} onClose={() => setRowMenu(null)} />
      <ServerFileEditorDrawer isOpen={Boolean(editorFile)} filePath={editorFile?.path || ''} initialContent={editorFile?.content || ''} saving={busy || !canUpdate} onClose={() => setEditorFile(null)} onSave={(p, c) => runAction(async () => { await serverManageRequest(mode, serverId, '/files/write', { method: 'POST', body: JSON.stringify({ file: p, content: c }) }); setEditorFile(null); }, 'files.saved')} />
      <ServerFileActionDrawers modal={modal} busy={busy} onClose={() => setModal(null)} onCreateFolder={(name) => runAction(() => serverManageRequest(mode, serverId, '/files/create-folder', { method: 'POST', body: JSON.stringify({ root: directory, name }) }), 'files.folderCreated')} onCreateFile={async (name) => { if (!isEditableFile({ name, isFile: true, mimetype: '', size: 0 })) { showError(t('files.editorNotText')); return; } setModal(null); setEditorFile({ path: joinServerPath(directory, name), content: '' }); }} onRename={(from, to) => runAction(() => serverManageRequest(mode, serverId, '/files/rename', { method: 'PUT', body: JSON.stringify({ root: directory, files: [{ from, to }] }) }), 'files.renamed')} onChmod={(file, fileMode) => runAction(() => serverManageRequest(mode, serverId, '/files/chmod', { method: 'POST', body: JSON.stringify({ root: directory, files: [{ file, mode: fileMode }] }) }), 'files.chmodDone')} onPull={(url, filename) => runAction(() => serverManageRequest(mode, serverId, '/files/pull', { method: 'POST', body: JSON.stringify({ url, directory, ...(filename ? { filename } : {}) }) }), 'files.pulled')} />
      <ServerFileMoveDrawer isOpen={Boolean(moving && moving.length > 0)} mode={mode} serverId={serverId} sourceDir={directory} items={moving || []} busy={busy} onClose={() => setMoving(null)} onMove={(targetDir) => runAction(async () => { if (!moving?.length) return; await serverManageRequest(mode, serverId, '/files/rename', { method: 'PUT', body: JSON.stringify({ root: '/', files: moving.map((item) => ({ from: getRelativeMovePath(directory, item.name), to: getRelativeMovePath(targetDir, item.name) })) }) }); setMoving(null); }, 'files.moved', true)} />
      <DeleteDrawer
        isOpen={Boolean(deleting && deleting.length > 0)}
        requireConfirmText={false}
        onClose={() => setDeleting(null)}
        onConfirm={async () => { if (deleting?.length) await runAction(() => serverManageRequest(mode, serverId, '/files/delete', { method: 'POST', body: JSON.stringify({ root: directory, files: deleting.map((d) => d.name) }) }), 'files.deleted', true); }}
        entityType={deleting?.length === 1 ? (deleting[0].isFile ? t('files.deleteEntity') : t('files.deleteFolderEntity')) : t('files.deleteItemsEntity')}
        entityName={deleting?.length === 1 ? deleting[0].name : t('files.deleteMultiple', { count: deleting?.length || 0 })}
        icon={deleting?.length === 1 ? <FileTypeIcon entry={deleting[0]} size={20} /> : undefined}
        entityContent={deleting && deleting.length > 1 ? <FileDeletePreview items={deleting} /> : undefined}
        entitySubText={deleting && deleting.length > 1 ? t('files.deleteMultiple', { count: deleting.length }) : undefined}
        warningPoints={[t('files.warnDelete'), t('files.warnCannotUndo')]}
      />
    </div>
  );
}
