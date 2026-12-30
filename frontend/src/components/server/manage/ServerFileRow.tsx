'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Folder,
  FileText,
  FileCode,
  FileJson,
  FileArchive,
  FileImage,
  MoreHorizontal,
  Check,
  Loader2,
  X,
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
  renaming?: boolean;
  renameBusy?: boolean;
  onRenameSubmit?: (nextName: string) => void;
  onRenameCancel?: () => void;
  onSelect: (index: number, entry: ServerFileEntry, event: React.MouseEvent) => void;
  onToggleSelect?: (index: number, entry: ServerFileEntry) => void;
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

interface FileRenameFormProps {
  entry: ServerFileEntry;
  busy: boolean;
  onSubmit: (nextName: string) => void;
  onCancel: () => void;
}

function FileRenameForm({ entry, busy, onSubmit, onCancel }: FileRenameFormProps) {
  const t = useTranslations('ServerManage');
  const [value, setValue] = useState(entry.name);
  const inputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    const stemEnd = entry.isFile ? entry.name.lastIndexOf('.') : entry.name.length;
    input.setSelectionRange(0, Math.max(0, stemEnd));
  }, [entry.isFile, entry.name]);

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      const el = formRef.current;
      if (!el || el.contains(e.target as Node)) return;
      onCancel();
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [onCancel]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const next = value.trim();
    if (!next || busy) return;
    onSubmit(next);
  };

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className="flex min-w-0 flex-1 flex-wrap sm:flex-nowrap items-center gap-1.5"
    >
      <input
        ref={inputRef}
        type="text"
        dir="ltr"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            if (!busy) onCancel();
          }
        }}
        disabled={busy}
        aria-label={t('files.newName')}
        className="h-8 min-w-[140px] flex-1 rounded-lg border border-line bg-surface-1 px-3 py-1 font-mono text-sm text-foreground outline-none disabled:opacity-60 disabled:cursor-not-allowed transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/30"
      />
      <button
        type="submit"
        disabled={busy || !value.trim()}
        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#FF5722] px-2.5 text-[10px] font-semibold text-white transition-all hover:bg-[#FF6B32] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] disabled:bg-surface-3 disabled:text-fg-dim disabled:cursor-not-allowed"
      >
        {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
        {t('common.save')}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={(e) => {
          e.stopPropagation();
          onCancel();
        }}
        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-line bg-surface-1 px-2.5 text-[10px] font-medium text-fg-secondary transition-all hover:bg-foreground/5 hover:text-fg-body active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <X size={13} />
        {t('common.cancel')}
      </button>
    </form>
  );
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
  renaming = false,
  renameBusy = false,
  onRenameSubmit,
  onRenameCancel,
  onSelect,
  onToggleSelect,
  onOpen,
  onOpenMenu,
  onContextMenu,
}: ServerFileRowProps) {
  const t = useTranslations('ServerManage');

  return (
    <div
      data-selected={selected ? 'true' : undefined}
      onClick={(e) => {
        if (renaming) return;
        e.stopPropagation();
        onSelect(index, entry, e);
      }}
      onDoubleClick={(e) => {
        if (renaming) return;
        e.stopPropagation();
        onOpen(entry);
      }}
      onContextMenu={(e) => {
        if (renaming) return;
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(entry, { x: e.clientX, y: e.clientY });
      }}
      className={`group relative flex flex-col gap-1 md:grid ${gridCols} md:gap-4 px-3 sm:px-4 py-3 md:py-2.5 md:items-center select-none md:rounded-md transition-colors cursor-default ${
        selected ? 'bg-foreground/[0.06] hover:bg-foreground/[0.08]' : 'hover:bg-foreground/[0.03]'
      } ${isCut ? 'opacity-55' : ''}`}
    >
      {selected && (
        <span className="pointer-events-none absolute start-1 top-2 bottom-2 w-[2px] rounded-full bg-foreground/35" />
      )}

      <div className="flex min-w-0 items-center justify-between gap-2 md:contents">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 text-xs text-foreground transition-all duration-200 ease-out">
          <FileTypeIcon entry={entry} />
          {renaming ? (
            <FileRenameForm
              entry={entry}
              busy={renameBusy}
              onSubmit={(nextName) => onRenameSubmit?.(nextName)}
              onCancel={() => onRenameCancel?.()}
            />
          ) : (
            <button
              type="button"
              onClick={(e) => {
                if (e.detail === 0) {
                  e.stopPropagation();
                  onOpen(entry);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  onOpen(entry);
                } else if (e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleSelect?.(index, entry);
                }
              }}
              className="min-w-0 truncate rounded px-0.5 -mx-0.5 text-start font-mono hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]"
            >
              {entry.name}
            </button>
          )}
        </div>

        {!renaming && (
          <div className="flex shrink-0 md:hidden" onDoubleClick={(e) => e.stopPropagation()}>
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
        )}
      </div>

      {!renaming && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 ps-[26px] text-[11px] text-fg-dim tabular-nums md:hidden">
          <span title={fullDate}>{relativeDate}</span>
          {entry.isFile && (
            <>
              <span className="text-fg-ghost" aria-hidden="true">·</span>
              <span className="font-mono">{formatBytes(entry.size)}</span>
            </>
          )}
        </div>
      )}

      <div className="hidden min-w-0 md:block">
        <span title={fullDate} className="text-[11px] text-fg-dim">
          {relativeDate}
        </span>
      </div>

      <div className="hidden min-w-0 md:block">
        <span className="truncate text-[11px] text-fg-dim">{typeLabel}</span>
      </div>

      <div className="hidden min-w-0 md:block md:text-end">
        <span className="font-mono text-[11px] text-fg-dim">
          {entry.isFile ? formatBytes(entry.size) : '—'}
        </span>
      </div>

      <div className="hidden justify-end md:flex" onDoubleClick={(e) => e.stopPropagation()}>
        {!renaming && (
          <RowActionButton
            title={t('files.actionsMenu')}
            onClick={(e) => {
              e.stopPropagation();
              onOpenMenu(entry, e.currentTarget.getBoundingClientRect());
            }}
          >
            <MoreHorizontal size={15} />
          </RowActionButton>
        )}
      </div>
    </div>
  );
}
