'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Plus,
  ChevronDown,
  RefreshCw,
  X,
  FilePlus,
  FolderPlus,
  Upload,
  Link2,
  ArrowUpDown,
  ClipboardPaste,
} from 'lucide-react';
import { formatBytes } from '@/hooks/server/manage';
import type { FileModalState } from './ServerFileActionDrawers';
import { FileActionMenu, FileMenuItem, FileMenuPosition } from './FileActionMenu';
import { ServerFilesOmnibar } from './ServerFilesOmnibar';
import type { FileSortDirection, FileSortField } from './fileManagerUtils';

interface ServerFilesToolbarProps {
  directory: string;
  loading: boolean;
  actionsDisabled: boolean;
  canCreate?: boolean;
  canUpdate?: boolean;
  shortcutsDisabled: boolean;
  maxUploadBytes?: number | null;
  searchQuery: string;
  sortField: FileSortField;
  sortDir: FileSortDirection;
  clipboardCount: number;
  canPaste: boolean;
  onSearchChange: (value: string) => void;
  onSortChange: (field: FileSortField, dir: FileSortDirection) => void;
  onNavigate: (dir: string) => void;
  onOpenModal: (modal: FileModalState) => void;
  onOpenUpload: () => void;
  onRefresh: () => void;
  onPasteHere: () => void;
  onClearClipboard: () => void;
}

type OpenMenu = 'new' | 'sort' | null;

export function ServerFilesToolbar({
  directory,
  loading,
  actionsDisabled,
  canCreate = true,
  canUpdate = true,
  shortcutsDisabled,
  maxUploadBytes,
  searchQuery,
  sortField,
  sortDir,
  clipboardCount,
  canPaste,
  onSearchChange,
  onSortChange,
  onNavigate,
  onOpenModal,
  onOpenUpload,
  onRefresh,
  onPasteHere,
  onClearClipboard,
}: ServerFilesToolbarProps) {
  const t = useTranslations('ServerManage');
  const tCommon = useTranslations('Common');
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [menuPos, setMenuPos] = useState<FileMenuPosition | null>(null);

  const toggleMenu = (name: Exclude<OpenMenu, null>, e: React.MouseEvent<HTMLButtonElement>) => {
    if (openMenu === name) {
      setOpenMenu(null);
      return;
    }
    setMenuPos({ anchorRect: e.currentTarget.getBoundingClientRect(), align: 'end' });
    setOpenMenu(name);
  };

  const newMenuItems: FileMenuItem[] = [
    { key: 'newfile', label: t('files.newFile'), icon: <FilePlus size={13} />, disabled: !canCreate, onSelect: () => onOpenModal({ kind: 'newfile' }) },
    { key: 'mkdir', label: t('files.newFolder'), icon: <FolderPlus size={13} />, disabled: !canCreate, onSelect: () => onOpenModal({ kind: 'mkdir' }) },
    { key: 'div-new', divider: true },
    {
      key: 'upload',
      label: t('files.upload'),
      icon: <Upload size={13} />,
      disabled: !canCreate,
      title: maxUploadBytes ? t('files.uploadMaxHint', { max: formatBytes(maxUploadBytes) }) : undefined,
      onSelect: onOpenUpload,
    },
    { key: 'pull', label: t('files.pull'), icon: <Link2 size={13} />, disabled: !canCreate, onSelect: () => onOpenModal({ kind: 'pull' }) },
  ];

  const sortMenuItems: FileMenuItem[] = [
    { key: 'name', label: t('files.colName'), checked: sortField === 'name', onSelect: () => onSortChange('name', sortDir) },
    { key: 'modified', label: t('files.colModified'), checked: sortField === 'modified', onSelect: () => onSortChange('modified', sortDir) },
    { key: 'type', label: t('files.colType'), checked: sortField === 'type', onSelect: () => onSortChange('type', sortDir) },
    { key: 'size', label: t('files.colSize'), checked: sortField === 'size', onSelect: () => onSortChange('size', sortDir) },
    { key: 'div-sort', divider: true },
    { key: 'asc', label: t('files.sortAsc'), checked: sortDir === 'asc', onSelect: () => onSortChange(sortField, 'asc') },
    { key: 'desc', label: t('files.sortDesc'), checked: sortDir === 'desc', onSelect: () => onSortChange(sortField, 'desc') },
  ];

  return (
    <div className="px-3 sm:px-4 pb-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            aria-label={tCommon('refresh')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-foreground/[0.08] bg-foreground/[0.03] text-fg-dim transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>

          <ServerFilesOmnibar
            directory={directory}
            searchQuery={searchQuery}
            shortcutsDisabled={shortcutsDisabled}
            onSearchChange={onSearchChange}
            onNavigate={onNavigate}
          />
        </div>

        <div className="flex items-center justify-end gap-2 sm:justify-start">
          {clipboardCount > 0 && (
            <div className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-foreground/[0.08] bg-foreground/[0.03] px-2 text-xs text-fg-secondary">
              <button
                type="button"
                disabled={actionsDisabled || !canUpdate || !canPaste}
                onClick={onPasteHere}
                title={t('files.readyToMove', { count: clipboardCount })}
                className="inline-flex items-center gap-1 text-[#FF5722] disabled:cursor-not-allowed disabled:text-fg-dim"
              >
                <ClipboardPaste size={13} />
                <span className="font-mono text-[11px]">{clipboardCount}</span>
              </button>
              <button type="button" onClick={onClearClipboard} aria-label={t('files.uploadClear')} className="rounded p-0.5 text-fg-dim hover:text-foreground">
                <X size={12} />
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={actionsDisabled || !canCreate}
            onClick={(e) => toggleMenu('new', e)}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-[#FF5722] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#FF6B32] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus size={14} />
            {t('files.newMenu')}
            <ChevronDown size={13} />
          </button>

          <button
            type="button"
            title={t('files.sortMenu')}
            aria-label={t('files.sortMenu')}
            onClick={(e) => toggleMenu('sort', e)}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-foreground/[0.08] bg-foreground/[0.03] px-2.5 text-fg-secondary transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <ArrowUpDown size={14} />
            <ChevronDown size={12} />
          </button>
        </div>
      </div>

      <FileActionMenu open={openMenu === 'new'} position={menuPos} items={newMenuItems} onClose={() => setOpenMenu(null)} />
      <FileActionMenu open={openMenu === 'sort'} position={menuPos} items={sortMenuItems} onClose={() => setOpenMenu(null)} />
    </div>
  );
}
