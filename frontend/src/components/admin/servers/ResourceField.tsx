'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { ChevronUp, ChevronDown } from 'lucide-react';
import type { ResourceFieldDef, ServerLimits } from './types';

interface ResourceFieldProps {
  field: ResourceFieldDef;
  value: number;
  onChange: (key: keyof ServerLimits, val: number) => void;
}

export function ResourceField({
  field,
  value,
  onChange,
}: ResourceFieldProps) {
  const t = useTranslations('admin.servers');
  const Icon = field.icon;

  const fieldLabelMap: Record<string, string> = {
    cpuPercent: t('cpu'),
    memoryMb: t('ram'),
    diskMb: t('disk'),
    backups: t('backups'),
    databases: t('databases'),
    allocations: t('allocations'),
  };

  return (
    <div className="relative group">
      <div className="mb-2 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-sm font-medium text-fg-secondary">
          <Icon size={14} className="text-fg-dim" />
          {fieldLabelMap[field.key] || field.label}
        </span>
      </div>
      <div className="relative">
        <input
          type="number"
          min={0}
          value={value}
          onChange={(e) =>
            onChange(field.key, e.target.value === '' ? 0 : parseInt(e.target.value, 10))
          }
          className="h-[42px] w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] ps-4 pe-16 text-sm text-fg-secondary tabular-nums outline-none transition-colors focus:border-[#FF5722]/60"
        />
        <div className="absolute end-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
          {field.unit && (
            <span className="pointer-events-none text-xs text-fg-dim font-medium me-0.5">
              {field.unit}
            </span>
          )}
          <div className="flex flex-col border-s border-foreground/[0.08] ps-1">
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => onChange(field.key, (value || 0) + 1)}
              className="rounded p-0.5 text-fg-dim transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
            >
              <ChevronUp size={11} strokeWidth={2.75} />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => onChange(field.key, Math.max(0, (value || 0) - 1))}
              className="rounded p-0.5 text-fg-dim transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
            >
              <ChevronDown size={11} strokeWidth={2.75} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
