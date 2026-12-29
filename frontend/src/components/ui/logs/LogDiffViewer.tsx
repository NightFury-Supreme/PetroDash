import React from 'react';
import { useMessages } from 'next-intl';
import { isDiffValue, isLegacyDiffString } from './logHelpers';
import { resolveFieldLabel, formatMetaValue } from './logFormatters';
import { DiffPills } from './LogInfoRow';

export type TranslationFn = { (key: string): string; has: (key: string) => boolean };

export const HIDDEN_VIEWER_KEYS = new Set([
  'actorRole',
  'actorUsername',
  'actorId',
  'adminRole',
  'adminUsername',
  'adminId',
  'performedByStaff',
  'suspendedByAdmin',
  'password',
  'currentPassword',
  'newPassword',
  'confirmPassword',
  'audience',
]);

export function DiffViewer({
  data,
  prefix = '',
  tCommon,
}: {
  data: Record<string, unknown>;
  prefix?: string;
  tCommon: TranslationFn;
}) {
  const messages = useMessages() as Record<string, unknown> | undefined;

  return (
    <>
      {Object.entries(data).map(([key, value]) => {
        if (HIDDEN_VIEWER_KEYS.has(key)) return null;
        const fullKey = prefix ? `${prefix}.${key}` : key;
        const displayKey = resolveFieldLabel(messages, fullKey);

        if (isDiffValue(value)) {
          return (
            <div
              key={fullKey}
              className="flex items-center justify-between gap-4 py-2 border-b border-foreground/[0.04] last:border-0"
            >
              <span className="font-sans text-[10px] text-foreground/55 shrink-0 truncate">
                {displayKey}
              </span>
              <DiffPills
                oldVal={formatMetaValue(fullKey, String(value.old ?? '-'), messages)}
                newVal={formatMetaValue(fullKey, String(value.new ?? '-'), messages)}
              />
            </div>
          );
        }

        if (isLegacyDiffString(value)) {
          const [oldVal, newVal] = value.split('->').map((s) => s.trim());
          return (
            <div
              key={fullKey}
              className="flex items-center justify-between gap-4 py-2 border-b border-foreground/[0.04] last:border-0"
            >
              <span className="font-sans text-[10px] text-foreground/55 shrink-0 truncate">
                {displayKey}
              </span>
              <DiffPills
                oldVal={formatMetaValue(fullKey, oldVal || '-', messages)}
                newVal={formatMetaValue(fullKey, newVal || '-', messages)}
              />
            </div>
          );
        }

        if (typeof value === 'object' && value !== null) {
          return (
            <DiffViewer
              key={fullKey}
              data={value as Record<string, unknown>}
              prefix={fullKey}
              tCommon={tCommon}
            />
          );
        }

        return null;
      })}
    </>
  );
}

export function CreatedViewer({
  data,
  prefix = '',
}: {
  data: Record<string, unknown>;
  prefix?: string;
  tCommon?: TranslationFn;
}) {
  const messages = useMessages() as Record<string, unknown> | undefined;

  return (
    <>
      {Object.entries(data).map(([key, value]) => {
        if (HIDDEN_VIEWER_KEYS.has(key)) return null;
        const fullKey = prefix ? `${prefix}.${key}` : key;
        const displayLabel = resolveFieldLabel(messages, key);

        if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
          return (
            <CreatedViewer
              key={fullKey}
              data={value as Record<string, unknown>}
              prefix={fullKey}
            />
          );
        }

        const rawStr = typeof value === 'string' ? value : String(value ?? '');

        return (
          <div
            key={fullKey}
            className="flex items-center justify-between gap-4 py-2 border-b border-foreground/[0.04] last:border-0"
          >
            <span className="font-sans text-[10px] text-foreground/50 shrink-0 truncate">
              {displayLabel}
            </span>
            <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400/70 break-all ml-auto text-right">
              {formatMetaValue(key, rawStr, messages)}
            </span>
          </div>
        );
      })}
    </>
  );
}
