import React from 'react';
import { useTranslations } from 'next-intl';
import type { Priority } from './types';

export function TicketPriorityBadge({ priority }: { priority?: Priority | string | null }) {
  const t = useTranslations('Tickets');
  const normalized = (priority || 'low').toLowerCase();

  const colorClass =
    normalized === 'high'
      ? 'bg-status-danger/10 text-status-danger border-status-danger/20'
      : normalized === 'medium'
      ? 'bg-status-warning/10 text-status-warning border-status-warning/20'
      : 'bg-surface-sunken/70 text-fg-dim border-line-card';

  const labelKey = `priorities.${normalized}`;
  const label = t.has(labelKey) ? t(labelKey) : priority || normalized;

  return (
    <span className={`inline-flex items-center whitespace-nowrap px-1.5 py-0.5 rounded text-[10px] font-medium capitalize border ${colorClass}`}>
      {label}
    </span>
  );
}
