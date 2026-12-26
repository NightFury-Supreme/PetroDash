'use client';

import { useTranslations } from 'next-intl';
import type { ServerFileEntry } from '@/hooks/server/manage';
import { FileTypeIcon } from './ServerFileRow';

interface FileDeletePreviewProps {
  items: ServerFileEntry[];
  maxVisible?: number;
}

export function FileDeletePreview({ items, maxVisible = 3 }: FileDeletePreviewProps) {
  const t = useTranslations('ServerManage');
  const visible = items.slice(0, maxVisible);
  const remaining = Math.max(0, items.length - visible.length);

  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5 leading-snug text-fg-body">
      {visible.map((item, idx) => (
        <span key={item.name} className="inline-flex min-w-0 max-w-full items-center gap-1.5">
          <FileTypeIcon entry={item} size={16} />
          <span className="truncate font-mono text-sm font-semibold">{item.name}</span>
          {idx < visible.length - 1 && <span className="text-fg-dim">,</span>}
        </span>
      ))}
      {remaining > 0 && (
        <span className="shrink-0 text-sm font-medium text-fg-dim">
          {t('files.moreItems', { count: remaining })}
        </span>
      )}
    </div>
  );
}
