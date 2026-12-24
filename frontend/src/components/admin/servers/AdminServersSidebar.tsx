'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Server, Clock, ShieldAlert } from 'lucide-react';

export type ActiveTab = 'servers' | 'queue' | 'suspended';

interface AdminServersSidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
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
        group relative flex w-full items-center gap-3 rounded-lg px-2.5 py-2
        text-left text-sm transition-colors focus-visible:outline-none
        focus-visible:ring-1 focus-visible:ring-foreground/30
        ${active ? 'bg-foreground/10 text-foreground' : 'text-fg-dim hover:bg-foreground/5 hover:text-fg-body'}
      `}
    >
      {Icon && <Icon size={17} strokeWidth={1.75} className="shrink-0" />}
      <span className="truncate flex-1">{children}</span>
    </button>
  );
}

export function AdminServersSidebar({
  activeTab,
  onSelectTab,
}: AdminServersSidebarProps) {
  const t = useTranslations('admin.servers');

  return (
    <aside className="w-full lg:w-48 shrink-0 pt-1">
      <nav className="space-y-1">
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
      </nav>
      <div className="mt-8 border-t border-line-card pt-6">
        <p className="text-xs text-fg-subtle">
          {t('sidebar.description')}
        </p>
      </div>
    </aside>
  );
}
