'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { FolderOpen, ArrowUp, ChevronUp, ChevronDown } from 'lucide-react';
import { ServerFilesSkeleton } from '@/components/skeletons/server/manage';
import { DeleteDrawer } from '@/components/ui/DeleteDrawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { joinServerPath, parentServerPath, serverManageRequest } from '@/hooks/server/manage';
import type { ServerAccess, ServerManageMode } from '@/hooks/server/manage';
import { hasServerPermission, isServerOwnerOrAdmin } from './subuserPermissions';
import { ServerFileEditorDrawer } from './ServerFileEditorDrawer';
import { isEditableFile } from './editorLanguages';
import { ServerFileActionDrawers } from './ServerFileActionDrawers';
import { ServerFileMoveDrawer } from './ServerFileMoveDrawer';
import { ServerFilesToolbar } from './ServerFilesToolbar';
import { ServerFileRow, FileTypeIcon } from './ServerFileRow';
import { FileDeletePreview } from './FileDeletePreview';
import { FileActionMenu } from './FileActionMenu';
import { buildFileRowMenuItems } from './fileRowMenu';
import { useFileSelection } from './useFileSelection';
import { useServerFiles } from './useServerFiles';
import {
  FileSortField,
  formatRelativeTime,
  getFileTypeLabel,
  getRelativeMovePath,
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
  const canDownload = canReadContent && (mode !== 'admin' || isServerOwnerOrAdmin(access));
  const t = useTranslations('ServerManage');
  const format = useFormatter();
  const locale = useLocale();

  const files = useServerFiles({ mode, serverId, canUpdate, canReadContent });

  const { selectRow, clearSelection, selectSingle } = useFileSelection({
    visibleEntries: files.visibleEntries,
    selectedEntries: files.selectedEntries,
    selected: files.selected,
    disabled: files.overlaysOpen,
    actionsDisabled,
    canPaste: files.canPaste && canUpdate,
    onSetSelected: files.setSelected,
    onCut: () => { if (canUpdate) files.setClipboard({ sourceDir: files.directory, names: files.selectedEntries.map((item) => item.name) }); },
    onPaste: () => { if (canUpdate) void files.handlePaste(); },
    onDelete: () => { if (canDelete) files.setDeleting(files.selectedEntries); },
    onRename: files.startRename,
    onOpen: files.openEntry,
  });

  const formatFullDate = (raw: string | null) => {
    if (!raw) return '—';
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? '—' : format.dateTime(d, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const renderSortIcon = (field: FileSortField) =>
    files.sortField === field ? (files.sortDir === 'asc' ? <ChevronUp size={11} /> : <ChevronDown size={11} />) : null;

  const activeTargets = files.rowMenu && files.selected.has(files.rowMenu.entry.name) && files.selectedEntries.length > 1
    ? files.selectedEntries
    : files.rowMenu
      ? [files.rowMenu.entry]
      : [];

  const rowMenuItems = files.rowMenu
    ? buildFileRowMenuItems({
        entry: files.rowMenu.entry,
        selectedCount: activeTargets.length,
        canPaste: files.canPaste,
        actionsDisabled,
        canReadContent,
        canDownload,
        canCreate,
        canUpdate,
        canDelete,
        canArchive,
        t: (key) => t(key),
        onOpen: files.openEntry,
        onDownload: (item) => void files.handleDownload(item),
        onMove: () => files.setMoving(activeTargets),
        onCut: () => files.setClipboard({ sourceDir: files.directory, names: activeTargets.map((i) => i.name) }),
        onPaste: () => void files.handlePaste(),
        onCopy: (item) => void files.runAction(() => serverManageRequest(mode, serverId, '/files/copy', { method: 'POST', body: JSON.stringify({ location: joinServerPath(files.directory, item.name) }) }), 'files.copiedFile'),
        onRename: (item) => files.startRename(item),
        onChmod: (item) => files.setModal({ kind: 'chmod', name: item.name, mode: item.modeBits }),
        onToggleArchive: (item, extract) => void files.runAction(() => serverManageRequest(mode, serverId, extract ? '/files/decompress' : '/files/compress', { method: 'POST', body: JSON.stringify(extract ? { root: files.directory, file: item.name } : { root: files.directory, files: [item.name] }) }), extract ? 'files.decompressed' : 'files.compressed'),
        onCompressSelected: () => void files.runAction(() => serverManageRequest(mode, serverId, '/files/compress', { method: 'POST', body: JSON.stringify({ root: files.directory, files: activeTargets.map((i) => i.name) }) }), 'files.compressed', true),
        onDelete: () => files.setDeleting(activeTargets),
        onClearSelection: clearSelection,
      })
    : [];

  return (
    <div className="w-full font-sans" onClick={clearSelection}>
      <div onClick={(e) => e.stopPropagation()}>
        <ServerFilesToolbar
          directory={files.directory}
          loading={files.loading}
          actionsDisabled={actionsDisabled}
          canCreate={canCreate}
          canUpdate={canUpdate}
          shortcutsDisabled={files.overlaysOpen}
          maxUploadBytes={maxUploadBytes}
          searchQuery={files.searchQuery}
          sortField={files.sortField}
          sortDir={files.sortDir}
          clipboardCount={files.clipboard?.names.length || 0}
          canPaste={files.canPaste}
          onSearchChange={files.setSearchQuery}
          onSortChange={(field, dir) => { files.setSortField(field); files.setSortDir(dir); }}
          onNavigate={files.navigate}
          onOpenModal={files.setModal}
          onOpenUpload={() => files.openUploadDrawer({ mode, serverId, directory: files.directory, maxUploadBytes })}
          onRefresh={() => void files.loadDirectory(files.directory)}
          onPasteHere={() => void files.handlePaste()}
          onClearClipboard={() => files.setClipboard(null)}
        />
      </div>

      <div className={`hidden md:grid ${GRID_COLS} gap-4 px-3 sm:px-4 pb-2.5 border-b border-foreground/[0.06] text-[9px] uppercase tracking-[0.13em] text-foreground/40`}>
        <button type="button" onClick={(e) => { e.stopPropagation(); files.toggleSort('name'); }} className="flex items-center gap-1 uppercase hover:text-foreground"><span>{t('files.colName')}</span>{renderSortIcon('name')}</button>
        <button type="button" onClick={(e) => { e.stopPropagation(); files.toggleSort('modified'); }} className="flex items-center gap-1 uppercase hover:text-foreground"><span>{t('files.colModified')}</span>{renderSortIcon('modified')}</button>
        <button type="button" onClick={(e) => { e.stopPropagation(); files.toggleSort('type'); }} className="flex items-center gap-1 uppercase hover:text-foreground"><span>{t('files.colType')}</span>{renderSortIcon('type')}</button>
        <button type="button" onClick={(e) => { e.stopPropagation(); files.toggleSort('size'); }} className="flex items-center justify-end gap-1 uppercase hover:text-foreground"><span>{t('files.colSize')}</span>{renderSortIcon('size')}</button>
        <span />
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:divide-y-0 md:border-y-0 md:space-y-0.5 md:pt-1">
        {files.directory !== '/' && (
          <div className="px-3 sm:px-4 py-2.5 md:py-2 md:rounded-md transition hover:bg-foreground/[0.03]">
            <button type="button" onClick={(e) => { e.stopPropagation(); files.navigate(parentServerPath(files.directory)); }} className="flex items-center gap-2.5 font-mono text-xs text-fg-dim hover:text-foreground"><ArrowUp size={13} /> ..</button>
          </div>
        )}
        {files.loading ? (
          <ServerFilesSkeleton rows={6} showToolbar={false} showHeader={false} />
        ) : files.visibleEntries.length === 0 ? (
          <EmptyState icon={FolderOpen} title={files.searchQuery.trim() ? t('files.noMatches') : t('files.empty')} />
        ) : (
          files.visibleEntries.map((entry, idx) => (
            <ServerFileRow
              key={entry.name}
              entry={entry}
              index={idx}
              gridCols={GRID_COLS}
              relativeDate={formatRelativeTime(entry.modifiedAt, locale)}
              fullDate={formatFullDate(entry.modifiedAt)}
              typeLabel={getFileTypeLabel(entry, files.folderLabel, files.fileLabel)}
              selected={files.selected.has(entry.name)}
              isCut={Boolean(files.clipboard && files.clipboard.sourceDir === files.directory && files.clipboard.names.includes(entry.name))}
              renaming={files.renamingName === entry.name}
              renameBusy={files.busy}
              onRenameSubmit={(nextName) => { void files.submitRename(entry.name, nextName); }}
              onRenameCancel={files.cancelRename}
              onSelect={(rowIndex, item, event) => {
                if (files.renamingName && item.name !== files.renamingName) files.cancelRename();
                selectRow(rowIndex, item, event);
              }}
              onToggleSelect={(rowIndex, item) => {
                if (files.renamingName && item.name !== files.renamingName) files.cancelRename();
                if (files.selected.has(item.name) && files.selected.size === 1) clearSelection();
                else selectSingle(item.name, rowIndex);
              }}
              onOpen={files.openEntry}
              onOpenMenu={(item, anchorRect) => {
                if (!files.selected.has(item.name)) selectSingle(item.name, idx);
                files.setRowMenu({ entry: item, position: { anchorRect, align: 'end' } });
              }}
              onContextMenu={(item, point) => {
                if (!files.selected.has(item.name)) selectSingle(item.name, idx);
                files.setRowMenu({ entry: item, position: { point } });
              }}
            />
          ))
        )}
      </div>

      {files.selectedEntries.length > 0 && (
        <div className="mt-2 px-3 sm:px-4 pt-2 border-t border-foreground/[0.06] text-[11px] text-fg-dim">
          {t('files.selectedCount', { count: files.selectedEntries.length })}
        </div>
      )}

      <FileActionMenu open={Boolean(files.rowMenu)} position={files.rowMenu?.position || null} items={rowMenuItems} onClose={() => files.setRowMenu(null)} />
      <ServerFileEditorDrawer isOpen={Boolean(files.editorFile)} filePath={files.editorFile?.path || ''} initialContent={files.editorFile?.content || ''} saving={files.busy || !canUpdate} onClose={() => files.setEditorFile(null)} onSave={(p, c) => files.runAction(async () => { await serverManageRequest(mode, serverId, '/files/write', { method: 'POST', body: JSON.stringify({ file: p, content: c }) }); files.setEditorFile(null); }, 'files.saved')} />
      <ServerFileActionDrawers modal={files.modal} busy={files.busy} onClose={() => files.setModal(null)} onCreateFolder={(name) => files.runAction(() => serverManageRequest(mode, serverId, '/files/create-folder', { method: 'POST', body: JSON.stringify({ root: files.directory, name }) }), 'files.folderCreated')} onCreateFile={async (name) => { if (!isEditableFile({ name, isFile: true, mimetype: '', size: 0 })) { files.showError(t('files.editorNotText')); return; } files.setModal(null); files.setEditorFile({ path: joinServerPath(files.directory, name), content: '' }); }} onChmod={(file, fileMode) => files.runAction(() => serverManageRequest(mode, serverId, '/files/chmod', { method: 'POST', body: JSON.stringify({ root: files.directory, files: [{ file, mode: fileMode }] }) }), 'files.chmodDone')} onPull={(url, filename) => files.runAction(() => serverManageRequest(mode, serverId, '/files/pull', { method: 'POST', body: JSON.stringify({ url, directory: files.directory, ...(filename ? { filename } : {}) }) }), 'files.pulled')} />
      <ServerFileMoveDrawer isOpen={Boolean(files.moving && files.moving.length > 0)} mode={mode} serverId={serverId} sourceDir={files.directory} items={files.moving || []} busy={files.busy} onClose={() => files.setMoving(null)} onMove={(targetDir) => files.runAction(async () => { const moveTargets = files.moving; if (!moveTargets?.length) return; await serverManageRequest(mode, serverId, '/files/rename', { method: 'PUT', body: JSON.stringify({ root: '/', files: moveTargets.map((item) => ({ from: getRelativeMovePath(files.directory, item.name), to: getRelativeMovePath(targetDir, item.name) })) }) }); files.setMoving(null); }, 'files.moved', true)} />
      <DeleteDrawer
        isOpen={Boolean(files.deleting && files.deleting.length > 0)}
        requireConfirmText={false}
        onClose={() => files.setDeleting(null)}
        onConfirm={async () => { const deleteTargets = files.deleting; if (deleteTargets?.length) await files.runAction(() => serverManageRequest(mode, serverId, '/files/delete', { method: 'POST', body: JSON.stringify({ root: files.directory, files: deleteTargets.map((d) => d.name) }) }), 'files.deleted', true); }}
        entityType={files.deleting?.length === 1 ? (files.deleting[0].isFile ? t('files.deleteEntity') : t('files.deleteFolderEntity')) : t('files.deleteItemsEntity')}
        entityName={files.deleting?.length === 1 ? files.deleting[0].name : t('files.deleteMultiple', { count: files.deleting?.length || 0 })}
        icon={files.deleting?.length === 1 ? <FileTypeIcon entry={files.deleting[0]} size={20} /> : undefined}
        entityContent={files.deleting && files.deleting.length > 1 ? <FileDeletePreview items={files.deleting} /> : undefined}
        entitySubText={files.deleting && files.deleting.length > 1 ? t('files.deleteMultiple', { count: files.deleting.length }) : undefined}
        warningPoints={[t('files.warnDelete'), t('files.warnCannotUndo')]}
      />
    </div>
  );
}
