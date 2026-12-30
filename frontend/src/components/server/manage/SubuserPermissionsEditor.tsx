'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, ChevronDown, ChevronRight, Search } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { SUBUSER_PERMISSION_GROUPS } from '@/hooks/server/manage';
import {
  ALL_SUBUSER_PERMISSIONS,
  GROUP_READ_PERMS,
  READ_ONLY_PERMISSIONS,
  applyGroupAccessLevel,
  formatPermissionLabel,
  getGroupAccessLevel,
  getPermissionDescKey,
} from './subuserPermissions';
import { DRAWER_INPUT, DRAWER_LABEL } from './drawerTableStyles';

interface SubuserPermissionsEditorProps {
  permissions: string[];
  allowedPermissions?: string[] | null;
  onChange: (next: string[]) => void;
}

export function SubuserPermissionsEditor({
  permissions,
  allowedPermissions = null,
  onChange,
}: SubuserPermissionsEditorProps) {
  const t = useTranslations('ServerManage');
  const [filter, setFilter] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ control: true, file: true });

  const canGrant = (perm: string) =>
    !allowedPermissions || allowedPermissions.includes('*') || allowedPermissions.includes(perm);

  const filteredGroups = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return Object.entries(SUBUSER_PERMISSION_GROUPS)
      .map(([group, perms]) => {
        const groupLabel = t(`users.permGroups.${group}`);
        if (!needle) return { group, groupLabel, perms };
        if (groupLabel.toLowerCase().includes(needle) || group.toLowerCase().includes(needle)) {
          return { group, groupLabel, perms };
        }
        const matchedPerms = perms.filter((p) => {
          const desc = t(`users.permDescriptions.${getPermissionDescKey(p)}`);
          return (
            p.toLowerCase().includes(needle) ||
            formatPermissionLabel(p).toLowerCase().includes(needle) ||
            desc.toLowerCase().includes(needle)
          );
        });
        return matchedPerms.length > 0 ? { group, groupLabel, perms: matchedPerms } : null;
      })
      .filter((entry): entry is { group: string; groupLabel: string; perms: string[] } => entry !== null);
  }, [filter, t]);

  const toggleGroup = (group: string) => {
    setExpanded((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  const togglePerm = (perm: string) => {
    if (!canGrant(perm)) return;
    onChange(permissions.includes(perm) ? permissions.filter((p) => p !== perm) : [...permissions, perm]);
  };

  const applySafe = (nextPerms: string[]) => {
    onChange(nextPerms.filter((p) => canGrant(p)));
  };

  const isSearching = Boolean(filter.trim());

  return (
    <div className="space-y-3 border-t border-foreground/[0.06] pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`${DRAWER_LABEL} mb-0`}>{t('users.permissions')}</span>
          <span className="font-mono text-[10px] tabular-nums text-fg-dim">
            {permissions.length}/{ALL_SUBUSER_PERMISSIONS.length}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          <button
            type="button"
            onClick={() => applySafe(READ_ONLY_PERMISSIONS)}
            className="text-fg-secondary transition-colors hover:text-foreground"
          >
            {t('users.presetReadOnly')}
          </button>
          <span className="text-foreground/[0.15]">·</span>
          <button
            type="button"
            onClick={() => applySafe(ALL_SUBUSER_PERMISSIONS)}
            className="text-fg-secondary transition-colors hover:text-foreground"
          >
            {t('users.presetFull')}
          </button>
          <span className="text-foreground/[0.15]">·</span>
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-fg-dim transition-colors hover:text-foreground"
          >
            {t('users.presetClear')}
          </button>
        </div>
      </div>

      <div className="relative">
        <Search size={14} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-fg-dim" />
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t('users.searchPermissions')}
          aria-label={t('users.searchPermissions')}
          className={`${DRAWER_INPUT} ps-9`}
        />
      </div>

      <div className="divide-y divide-foreground/[0.06] border-b border-foreground/[0.06]">
        {filteredGroups.map(({ group, groupLabel, perms }) => {
          const allGroupPerms = SUBUSER_PERMISSION_GROUPS[group] || [];
          const activeCount = allGroupPerms.filter((p) => permissions.includes(p)).length;
          const level = getGroupAccessLevel(group, permissions);
          const hasReadPreset = (GROUP_READ_PERMS[group] || []).length > 0;
          const isOpen = isSearching || Boolean(expanded[group]);
          const groupLocked = allGroupPerms.every((p) => !canGrant(p));

          return (
            <div key={group} className={groupLocked ? 'opacity-50' : ''}>
              <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleGroup(group)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-start"
                >
                  {isOpen ? (
                    <ChevronDown size={14} className="shrink-0 text-fg-dim" />
                  ) : (
                    <ChevronRight size={14} className="shrink-0 text-fg-dim rtl:rotate-180" />
                  )}
                  <span className="truncate text-xs font-medium text-foreground/90">{groupLabel}</span>
                  <span className="font-mono text-[10px] tabular-nums text-fg-dim">
                    {activeCount}/{allGroupPerms.length}
                  </span>
                  {level === 'custom' && (
                    <span className="text-[10px] font-medium text-fg-muted">
                      {t('users.levelCustom')}
                    </span>
                  )}
                </button>

                <div className="inline-flex shrink-0 items-center rounded-md border border-foreground/[0.06] bg-foreground/[0.02] p-0.5 text-[10px] font-medium">
                  <button
                    type="button"
                    disabled={groupLocked}
                    onClick={() => applySafe(applyGroupAccessLevel(group, permissions, 'none'))}
                    className={`rounded px-2 py-1 transition-colors disabled:cursor-not-allowed ${
                      level === 'none'
                        ? 'bg-foreground/[0.1] text-foreground'
                        : 'text-fg-dim hover:text-foreground'
                    }`}
                  >
                    {t('users.levelNone')}
                  </button>
                  {hasReadPreset && (
                    <button
                      type="button"
                      disabled={groupLocked}
                      onClick={() => applySafe(applyGroupAccessLevel(group, permissions, 'read'))}
                      className={`rounded px-2 py-1 transition-colors disabled:cursor-not-allowed ${
                        level === 'read'
                          ? 'bg-foreground/[0.1] text-foreground'
                          : 'text-fg-dim hover:text-foreground'
                      }`}
                    >
                      {t('users.levelRead')}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={groupLocked}
                    onClick={() => applySafe(applyGroupAccessLevel(group, permissions, 'all'))}
                    className={`rounded px-2 py-1 transition-colors disabled:cursor-not-allowed ${
                      level === 'all'
                        ? 'bg-foreground/[0.1] text-foreground'
                        : 'text-fg-dim hover:text-foreground'
                    }`}
                  >
                    {t('users.levelAll')}
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="grid grid-cols-1 gap-x-4 gap-y-1 pb-3 ps-5 sm:grid-cols-2">
                  {perms.map((perm) => {
                    const checked = permissions.includes(perm);
                    const allowed = canGrant(perm);
                    return (
                      <button
                        key={perm}
                        type="button"
                        aria-pressed={checked}
                        disabled={!allowed}
                        onClick={() => togglePerm(perm)}
                        className="flex items-start justify-between gap-3 rounded-md px-2 py-2 text-start transition-colors hover:bg-foreground/[0.03] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
                      >
                        <span className="min-w-0">
                          <span className={`block truncate text-xs ${checked ? 'font-medium text-foreground' : 'text-fg-secondary'}`}>
                            {formatPermissionLabel(perm)}
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-fg-dim">
                            {t(`users.permDescriptions.${getPermissionDescKey(perm)}`)}
                          </span>
                        </span>
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                            checked
                              ? 'border-foreground/75 bg-foreground/85 text-background'
                              : 'border-foreground/[0.18] bg-transparent'
                          }`}
                        >
                          {checked && <Check size={10} strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        {filteredGroups.length === 0 && (
          <EmptyState icon={Search} title={t('users.noPermissionsMatch')} className="py-10" />
        )}
      </div>
    </div>
  );
}
