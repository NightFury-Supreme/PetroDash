'use client';

import { useTranslations } from 'next-intl';
import {
  Terminal,
  FolderOpen,
  ClipboardList,
  Archive,
  Database,
  Network,
  SlidersHorizontal,
  CalendarClock,
  Users,
  KeyRound,
  Settings,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { AdminSideItem } from '@/components/admin/users/AdminSideItem';
import type { ServerAccess } from '@/hooks/server/manage';
import type { ServerManageModuleKey } from './ServerModuleDrawer';
import { hasServerPermission, isServerOwnerOrAdmin } from './subuserPermissions';
import { getSafeHttpUrl } from '@/utils/safeUrl';

export type ServerManageTabKey = 'console' | 'files' | 'logs';

type IconComp = React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;

const PRIMARY_TABS: Array<{ key: ServerManageTabKey; icon: IconComp; perm: string }> = [
  { key: 'console', icon: Terminal, perm: 'control.console' },
  { key: 'files', icon: FolderOpen, perm: 'file.read' },
  { key: 'logs', icon: ClipboardList, perm: 'activity.read' },
];

const MODULE_DRAWERS: Array<{ key: ServerManageModuleKey; icon: IconComp; perm: string }> = [
  { key: 'backups', icon: Archive, perm: 'backup.read' },
  { key: 'databases', icon: Database, perm: 'database.read' },
  { key: 'network', icon: Network, perm: 'allocation.read' },
  { key: 'startup', icon: SlidersHorizontal, perm: 'startup.read' },
  { key: 'schedules', icon: CalendarClock, perm: 'schedule.read' },
  { key: 'users', icon: Users, perm: 'user.read' },
  { key: 'sftp', icon: KeyRound, perm: 'file.sftp' },
];

interface ServerManageTabNavProps {
  activeTab: ServerManageTabKey;
  activeModule: ServerManageModuleKey | null;
  access?: ServerAccess;
  panelUrl?: string;
  canDelete: boolean;
  onChangeTab: (tab: ServerManageTabKey) => void;
  onOpenModule: (module: ServerManageModuleKey) => void;
  onOpenSettings: () => void;
  onDelete: () => void;
}

export function ServerManageTabNav({
  activeTab,
  activeModule,
  access,
  panelUrl,
  canDelete,
  onChangeTab,
  onOpenModule,
  onOpenSettings,
  onDelete,
}: ServerManageTabNavProps) {
  const t = useTranslations('ServerManage');
  const tDashboard = useTranslations('Dashboard');
  const ownerOrAdmin = isServerOwnerOrAdmin(access);
  const visibleTabs = PRIMARY_TABS.filter((item) => hasServerPermission(access, item.perm));
  const visibleModules = MODULE_DRAWERS.filter((item) => hasServerPermission(access, item.perm));

  return (
    <aside className="w-full shrink-0 pt-1 lg:w-48">
      <div className="lg:sticky lg:top-6">
        {visibleTabs.length > 0 && (
          <>
            <div className="mb-2 lg:mb-4">
              <p className="text-[11px] font-medium uppercase tracking-widest text-fg-faint">
                {t('headerTitle')}
              </p>
            </div>
            <nav className="flex flex-row overflow-x-auto gap-1 pb-2 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
              {visibleTabs.map(({ key, icon }) => (
                <AdminSideItem
                  key={key}
                  icon={icon}
                  label={t(`tabs.${key}`)}
                  active={activeTab === key && !activeModule}
                  onClick={() => onChangeTab(key)}
                />
              ))}
            </nav>
          </>
        )}

        {visibleModules.length > 0 && (
          <>
            <div className="mt-2 mb-2 border-t border-line-card pt-3 lg:mt-6 lg:mb-3 lg:pt-5">
              <p className="text-[11px] font-medium uppercase tracking-widest text-fg-faint">
                {t('common.actions')}
              </p>
            </div>
            <nav className="flex flex-row overflow-x-auto gap-1 pb-2 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
              {visibleModules.map(({ key, icon }) => (
                <AdminSideItem
                  key={key}
                  icon={icon}
                  label={t(`tabs.${key}`)}
                  active={activeModule === key}
                  onClick={() => onOpenModule(key)}
                />
              ))}
            </nav>
          </>
        )}

        {ownerOrAdmin && (
          <div className="mt-2 border-t border-line-card pt-3 lg:mt-6 lg:pt-4">
            <nav className="flex flex-row overflow-x-auto gap-1 pb-2 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
              <AdminSideItem
                icon={Settings}
                label={t('tabs.settings')}
                onClick={onOpenSettings}
              />
              {(() => {
                const safePanelUrl = getSafeHttpUrl(panelUrl);
                if (!safePanelUrl) return null;
                return (
                  <a
                    href={safePanelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group relative flex shrink-0 whitespace-nowrap lg:w-full lg:shrink items-center gap-2.5 lg:gap-3 rounded-lg px-2.5 py-2 text-start text-sm text-fg-dim transition-colors hover:bg-foreground/5 hover:text-fg-body focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/30"
                  >
                    <ExternalLink size={17} strokeWidth={1.75} className="shrink-0" />
                    <span className="truncate">{t('openExternalPanel')}</span>
                  </a>
                );
              })()}
              {canDelete ? (
                <AdminSideItem
                  icon={Trash2}
                  label={tDashboard('deleteServer')}
                  danger
                  onClick={onDelete}
                />
              ) : (
                <button
                  type="button"
                  disabled
                  className="flex shrink-0 whitespace-nowrap lg:w-full lg:shrink cursor-not-allowed items-center gap-2.5 lg:gap-3 rounded-lg px-2.5 py-2 text-start text-sm text-red-500/40"
                >
                  <Trash2 size={17} strokeWidth={1.75} className="shrink-0" />
                  <span className="truncate">{tDashboard('deleteServer')}</span>
                </button>
              )}
            </nav>
          </div>
        )}
      </div>
    </aside>
  );
}
