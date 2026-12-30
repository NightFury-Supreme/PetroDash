import {
  FolderOpen,
  FolderInput,
  Edit2,
  Download,
  Scissors,
  Copy,
  PencilLine,
  Shield,
  Archive,
  PackageOpen,
  Trash2,
  X,
} from 'lucide-react';
import { isArchiveFile } from '@/hooks/server/manage';
import type { ServerFileEntry } from '@/hooks/server/manage';
import type { FileMenuItem } from './FileActionMenu';
import { isEditableFile } from './editorLanguages';

interface BuildFileRowMenuOptions {
  entry: ServerFileEntry;
  selectedCount: number;
  canPaste: boolean;
  actionsDisabled: boolean;
  canReadContent?: boolean;
  canDownload?: boolean;
  canCreate?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
  canArchive?: boolean;
  t: (key: string) => string;
  onOpen: (entry: ServerFileEntry) => void;
  onDownload: (entry: ServerFileEntry) => void;
  onMove: () => void;
  onCut: () => void;
  onPaste: () => void;
  onCopy: (entry: ServerFileEntry) => void;
  onRename: (entry: ServerFileEntry) => void;
  onChmod: (entry: ServerFileEntry) => void;
  onToggleArchive: (entry: ServerFileEntry, extract: boolean) => void;
  onCompressSelected: () => void;
  onDelete: () => void;
  onClearSelection: () => void;
}

export function buildFileRowMenuItems({
  entry,
  selectedCount,
  canPaste,
  actionsDisabled,
  canReadContent = true,
  canDownload = canReadContent,
  canCreate = true,
  canUpdate = true,
  canDelete = true,
  canArchive = true,
  t,
  onOpen,
  onDownload,
  onMove,
  onCut,
  onPaste,
  onCopy,
  onRename,
  onChmod,
  onToggleArchive,
  onCompressSelected,
  onDelete,
  onClearSelection,
}: BuildFileRowMenuOptions): FileMenuItem[] {
  const allowUpdate = !actionsDisabled && canUpdate;
  const allowCreate = !actionsDisabled && canCreate;
  const allowDelete = !actionsDisabled && canDelete;
  const allowArchive = !actionsDisabled && canArchive;

  if (selectedCount > 1) {
    const multi: FileMenuItem[] = [
      { key: 'move', label: t('files.move'), icon: <FolderInput size={13} />, disabled: !allowUpdate, onSelect: onMove },
      { key: 'cut', label: t('files.cut'), icon: <Scissors size={13} />, disabled: !allowUpdate, onSelect: onCut },
      { key: 'compress', label: t('files.compress'), icon: <Archive size={13} />, disabled: !allowArchive, onSelect: onCompressSelected },
    ];
    if (canPaste) {
      multi.push({ key: 'paste', label: t('files.paste'), icon: <FolderOpen size={13} />, disabled: !allowUpdate, onSelect: onPaste });
    }
    multi.push(
      { key: 'clear', label: t('files.clearSelection'), icon: <X size={13} />, onSelect: onClearSelection },
      { key: 'div-m', divider: true },
      { key: 'delete', label: t('files.delete'), icon: <Trash2 size={13} />, disabled: !allowDelete, danger: true, onSelect: onDelete }
    );
    return multi;
  }

  const canEdit = entry.isFile && isEditableFile(entry) && canReadContent;
  const items: FileMenuItem[] = entry.isFile
    ? [
        ...(canEdit
          ? [{ key: 'edit', label: t('files.edit'), icon: <Edit2 size={13} />, onSelect: () => onOpen(entry) }]
          : []),
        { key: 'download', label: t('files.download'), icon: <Download size={13} />, disabled: !canDownload, onSelect: () => onDownload(entry) },
        { key: 'div-1', divider: true },
      ]
    : [
        { key: 'open', label: t('files.open'), icon: <FolderOpen size={13} />, onSelect: () => onOpen(entry) },
        { key: 'div-1', divider: true },
      ];

  items.push(
    { key: 'move', label: t('files.move'), icon: <FolderInput size={13} />, disabled: !allowUpdate, onSelect: onMove },
    { key: 'cut', label: t('files.cut'), icon: <Scissors size={13} />, disabled: !allowUpdate, onSelect: onCut }
  );
  if (canPaste) {
    items.push({ key: 'paste', label: t('files.paste'), icon: <FolderOpen size={13} />, disabled: !allowUpdate, onSelect: onPaste });
  }
  if (entry.isFile) {
    items.push({ key: 'copy', label: t('files.copy'), icon: <Copy size={13} />, disabled: !allowCreate, onSelect: () => onCopy(entry) });
  }
  items.push(
    { key: 'rename', label: t('files.rename'), icon: <PencilLine size={13} />, disabled: !allowUpdate, onSelect: () => onRename(entry) },
    { key: 'chmod', label: t('files.chmod'), icon: <Shield size={13} />, disabled: !allowUpdate, onSelect: () => onChmod(entry) },
    isArchiveFile(entry.name)
      ? { key: 'extract', label: t('files.decompress'), icon: <PackageOpen size={13} />, disabled: !allowArchive, onSelect: () => onToggleArchive(entry, true) }
      : { key: 'compress', label: t('files.compress'), icon: <Archive size={13} />, disabled: !allowArchive, onSelect: () => onToggleArchive(entry, false) },
    { key: 'div-2', divider: true },
    { key: 'delete', label: t('files.delete'), icon: <Trash2 size={13} />, disabled: !allowDelete, danger: true, onSelect: onDelete }
  );
  return items;
}
