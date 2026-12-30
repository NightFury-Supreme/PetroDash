'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Server, Clock, ShieldAlert, Trash2 } from 'lucide-react';

export type ActiveTab = 'servers' | 'queue' | 'suspended' | 'purge';

interface AdminServersSidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  isAdmin?: boolean;
}

function NavItem({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon?: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`
        group relative flex shrink-0 whitespace-nowrap lg:w-full lg:shrink items-center gap-2.5 lg:gap-3 rounded-lg px-2.5 py-2
        text-start text-sm transition-colors focus-visible:outline-none
        focus-visible:ring-1 focus-visible:ring-foreground/30
        ${active ? 'bg-foreground/10 text-foreground' : 'text-fg-dim hover:bg-foreground/5 hover:text-fg-body'}
      `}
    >
      {Icon && <Icon size={17} strokeWidth={1.75} className="shrink-0" />}
      <span className="truncate lg:flex-1">{children}</span>
    </button>
  );
}

export function AdminServersSidebar({
  activeTab,
  onSelectTab,
  isAdmin = false,
}: AdminServersSidebarProps) {
  const t = useTranslations('admin.servers');

  return (
    <aside className="w-full lg:w-48 shrink-0 pt-1">
      <nav className="flex flex-row overflow-x-auto gap-1 pb-2 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
        <NavItem
          active={activeTab === 'servers'}
          onClick={() => onSelectTab('servers')}
          icon={Server}
        >
          {t('tabs.allServers')}
        </NavItem>
        <NavItem
          active={activeTab === 'queue'}
          onClick={() => onSelectTab('queue')}
          icon={Clock}
        >
          {t('tabs.queue')}
        </NavItem>
        <NavItem
          active={activeTab === 'suspended'}
          onClick={() => onSelectTab('suspended')}
          icon={ShieldAlert}
        >
          {t('tabs.suspended')}
        </NavItem>
        {isAdmin && (
          <NavItem
            active={activeTab === 'purge'}
            onClick={() => onSelectTab('purge')}
            icon={Trash2}
          >
            {t('tabs.purge')}
          </NavItem>
        )}
      </nav>
      <div className="hidden lg:block mt-8 border-t border-line-card pt-6">
        <p className="text-xs text-fg-subtle">
          {t('sidebar.description')}
        </p>
      </div>
    </aside>
  );
}
