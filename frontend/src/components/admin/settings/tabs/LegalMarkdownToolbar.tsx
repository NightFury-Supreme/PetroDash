'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import {
  Bold,
  Code,
  Code2,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Strikethrough,
  Table2,
} from 'lucide-react';
import type { MarkdownToolId } from '@/components/legal';

interface LegalMarkdownToolbarProps {
  disabled: boolean;
  onAction: (toolId: MarkdownToolId) => void;
}

const TOOLBAR_ITEMS: Array<{
  id: MarkdownToolId;
  icon: React.ComponentType<{ size?: number }>;
  labelKey: string;
}> = [
  { id: 'h2', icon: Heading2, labelKey: 'mdH2' },
  { id: 'h3', icon: Heading3, labelKey: 'mdH3' },
  { id: 'bold', icon: Bold, labelKey: 'mdBold' },
  { id: 'italic', icon: Italic, labelKey: 'mdItalic' },
  { id: 'strike', icon: Strikethrough, labelKey: 'mdStrike' },
  { id: 'link', icon: Link2, labelKey: 'mdLink' },
  { id: 'bullet', icon: List, labelKey: 'mdBullet' },
  { id: 'ordered', icon: ListOrdered, labelKey: 'mdOrdered' },
  { id: 'task', icon: ListChecks, labelKey: 'mdTask' },
  { id: 'quote', icon: Quote, labelKey: 'mdQuote' },
  { id: 'code', icon: Code, labelKey: 'mdCode' },
  { id: 'codeBlock', icon: Code2, labelKey: 'mdCodeBlock' },
  { id: 'table', icon: Table2, labelKey: 'mdTable' },
  { id: 'hr', icon: Minus, labelKey: 'mdDivider' },
];

export function LegalMarkdownToolbar({ disabled, onAction }: LegalMarkdownToolbarProps) {
  const t = useTranslations('AdminSettings');

  return (
    <div className="flex overflow-x-auto scrollbar-none sm:flex-wrap items-center gap-0.5 border-b border-foreground/[0.06] px-3 py-1.5 sm:px-7">
      {TOOLBAR_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            title={t(item.labelKey)}
            aria-label={t(item.labelKey)}
            disabled={disabled}
            onClick={() => onAction(item.id)}
            className="flex h-8 w-8 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-md text-fg-dim transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:opacity-40"
          >
            <Icon size={14} />
          </button>
        );
      })}
    </div>
  );
}
