'use client';

import {
  Folder,
  FileText,
  FileCode,
  FileJson,
  FileArchive,
  FileImage,
  MoreHorizontal,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { RowActionButton } from '@/components/ui/RowActionButton';
import { formatBytes, isArchiveFile } from '@/hooks/server/manage';
import type { ServerFileEntry } from '@/hooks/server/manage';
import { getFileExtension } from './fileManagerUtils';

interface ServerFileRowProps {
  entry: ServerFileEntry;
  index: number;
  gridCols: string;
  relativeDate: string;
  fullDate: string;
  typeLabel: string;
  selected: boolean;
  isCut: boolean;
  onSelect: (index: number, entry: ServerFileEntry, event: React.MouseEvent) => void;
  onOpen: (entry: ServerFileEntry) => void;
  onOpenMenu: (entry: ServerFileEntry, anchorRect: DOMRect) => void;
  onContextMenu: (entry: ServerFileEntry, point: { x: number; y: number }) => void;
}

const CODE_EXTS = new Set(['js', 'ts', 'tsx', 'jsx', 'mjs', 'cjs', 'py', 'sh', 'yml', 'yaml', 'toml', 'ini', 'conf', 'cfg', 'xml', 'sql', 'properties', 'env', 'lua', 'java', 'go', 'rs']);
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'bmp']);

export function FileTypeIcon({ entry, size = 16 }: { entry: ServerFileEntry; size?: number }) {
  if (!entry.isFile) {
    return <Folder size={size} className="shrink-0 fill-[#FF5722]/20 text-[#FF5722]" />;
  }
  const ext = getFileExtension(entry.name);
  if (isArchiveFile(entry.name) || ext === 'jar' || ext === 'rar' || ext === '7z') {
    return <FileArchive size={size} className="shrink-0 text-amber-500" />;
  }
  if (ext === 'json') {
    return <FileJson size={size} className="shrink-0 text-yellow-500" />;
  }
  if (IMAGE_EXTS.has(ext)) {
    return <FileImage size={size} className="shrink-0 text-emerald-500" />;
  }
  if (CODE_EXTS.has(ext)) {
    return <FileCode size={size} className="shrink-0 text-sky-500" />;
  }
  return <FileText size={size} className="shrink-0 text-fg-dim" />;
}

export function ServerFileRow({
  entry,
  index,
  gridCols,
  relativeDate,
  fullDate,
  typeLabel,
  selected,
  isCut,
  onSelect,
  onOpen,
  onOpenMenu,
  onContextMenu,
}: ServerFileRowProps) {
  const t = useTranslations('ServerManage');

  return (
    <div
      role="row"
      aria-selected={selected}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(index, entry, e);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onOpen(entry);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(entry, { x: e.clientX, y: e.clientY });
      }}
      className={`group relative grid grid-cols-1 ${gridCols} gap-2 md:gap-4 px-4 py-2.5 items-center select-none rounded-md transition-colors cursor-default ${
        selected ? 'bg-foreground/[0.06] hover:bg-foreground/[0.08]' : 'hover:bg-foreground/[0.03]'
      } ${isCut ? 'opacity-55' : ''}`}
    >
      {selected && (
        <span className="pointer-events-none absolute start-1 top-2 bottom-2 w-[2px] rounded-full bg-foreground/35" />
      )}

      <div className="flex min-w-0 items-center gap-2.5 text-xs text-foreground">
        <FileTypeIcon entry={entry} />
        <span className="truncate font-mono">{entry.name}</span>
      </div>

      <div className="min-w-0 ps-6 md:ps-0">
        <span className="me-1.5 text-[9px] uppercase tracking-[0.13em] text-foreground/35 md:hidden">
          {t('files.colModified')}:
        </span>
        <span title={fullDate} className="text-[11px] text-foreground/55">
          {relativeDate}
        </span>
      </div>

      <div className="hidden min-w-0 md:block">
        <span className="truncate text-[11px] text-foreground/50">{typeLabel}</span>
      </div>

      <div className="min-w-0 ps-6 md:ps-0 md:text-end">
        <span className="me-1.5 text-[9px] uppercase tracking-[0.13em] text-foreground/35 md:hidden">
          {t('files.colSize')}:
        </span>
        <span className="font-mono text-[11px] text-foreground/55">
          {entry.isFile ? formatBytes(entry.size) : '—'}
        </span>
      </div>

      <div className="flex justify-end" onDoubleClick={(e) => e.stopPropagation()}>
        <RowActionButton
          title={t('files.actionsMenu')}
          onClick={(e) => {
            e.stopPropagation();
            onOpenMenu(entry, e.currentTarget.getBoundingClientRect());
          }}
        >
          <MoreHorizontal size={15} />
        </RowActionButton>
      </div>
    </div>
  );
}
