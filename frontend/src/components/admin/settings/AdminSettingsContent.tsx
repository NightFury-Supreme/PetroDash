import React from 'react';
import { UpdateSystem } from '../updates';
import { useTabQueryParam } from '@/hooks/useTabQueryParam';
import {
  Palette,
  Globe,
  ShieldCheck,
  Server,
  Users,
  RefreshCw,
  Mail,
  Scale,
} from 'lucide-react';
import { AdminSettingsContentProps } from './types';
import { SideItem, GoogleIcon } from './Shared';
import { BrandTab } from './tabs/BrandTab';
import { LocalizationTab } from './tabs/LocalizationTab';
import { AuthTab } from './tabs/AuthTab';
import { EmailTab } from './tabs/EmailTab';
import { ResourcesTab } from './tabs/ResourcesTab';
import { ReferralsTab } from './tabs/ReferralsTab';
import { AdSenseTab } from './tabs/AdSenseTab';
import { LegalTab } from './tabs/LegalTab';
import { useTranslations } from 'next-intl';

type SettingsTabId =
  | 'brand'
  | 'localization'
  | 'legal'
  | 'auth'
  | 'email'
  | 'resources'
  | 'referrals'
  | 'adsense'
  | 'updates';

interface SettingsNavItem {
  id: SettingsTabId;
  icon: React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;
  labelKey: string;
}

interface SettingsNavGroup {
  id: string;
  labelKey: string;
  items: SettingsNavItem[];
}

const SETTINGS_GROUPS: SettingsNavGroup[] = [
  {
    id: 'general',
    labelKey: 'categoryGeneral',
    items: [
      { id: 'brand', icon: Palette, labelKey: 'brand' },
      { id: 'localization', icon: Globe, labelKey: 'localization' },
      { id: 'legal', icon: Scale, labelKey: 'legal' },
    ],
  },
  {
    id: 'access',
    labelKey: 'categoryAccess',
    items: [
      { id: 'auth', icon: ShieldCheck, labelKey: 'authentication' },
      { id: 'email', icon: Mail, labelKey: 'email' },
    ],
  },
  {
    id: 'hosting',
    labelKey: 'categoryHosting',
    items: [
      { id: 'resources', icon: Server, labelKey: 'defaultResources' },
      { id: 'referrals', icon: Users, labelKey: 'referrals' },
      { id: 'adsense', icon: GoogleIcon, labelKey: 'googleAdSense' },
    ],
  },
  {
    id: 'system',
    labelKey: 'categorySystem',
    items: [
      { id: 'updates', icon: RefreshCw, labelKey: 'systemUpdates' },
    ],
  },
];

const SETTINGS_TAB_IDS: readonly SettingsTabId[] = SETTINGS_GROUPS.flatMap((g) => g.items.map((i) => i.id));

function renderSettingsTab(tab: SettingsTabId) {
  switch (tab) {
    case 'brand': return <BrandTab />;
    case 'localization': return <LocalizationTab />;
    case 'legal': return <LegalTab />;
    case 'auth': return <AuthTab />;
    case 'email': return <EmailTab />;
    case 'resources': return <ResourcesTab />;
    case 'referrals': return <ReferralsTab />;
    case 'adsense': return <AdSenseTab />;
    case 'updates':
      return (
        <div className="space-y-6 animate-in fade-in duration-200">
          <UpdateSystem />
        </div>
      );
    default: return <BrandTab />;
  }
}

export function AdminSettingsContent(_props?: AdminSettingsContentProps) {
  const [activeTab, handleSelectTab] = useTabQueryParam<SettingsTabId>(SETTINGS_TAB_IDS, 'brand');
  const t = useTranslations('AdminSettings');

  return (
    <div className="flex flex-col lg:flex-row gap-5 lg:gap-10 items-start">
      <aside className="w-full lg:w-56 shrink-0">
        <div className="lg:sticky lg:top-6">
          <nav
            aria-label={t('settings')}
            className="flex flex-row items-center overflow-x-auto gap-1 pb-2 border-b border-foreground/[0.06] scrollbar-none lg:flex-col lg:items-stretch lg:overflow-visible lg:pb-0 lg:border-b-0 lg:gap-5"
          >
            {SETTINGS_GROUPS.map((group, groupIdx) => (
              <div
                key={group.id}
                className={`flex flex-row items-center gap-1 lg:flex-col lg:items-stretch ${
                  groupIdx > 0 ? 'ms-2 ps-2 border-s border-foreground/[0.08] lg:ms-0 lg:ps-0 lg:border-s-0' : ''
                }`}
              >
                <p className="hidden lg:block px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-fg-faint">
                  {t(group.labelKey)}
                </p>
                {group.items.map((item) => (
                  <SideItem
                    key={item.id}
                    icon={item.icon}
                    label={t(item.labelKey)}
                    active={activeTab === item.id}
                    onClick={() => handleSelectTab(item.id)}
                  />
                ))}
              </div>
            ))}
          </nav>
        </div>
      </aside>

      <div className="flex-1 min-w-0 w-full space-y-5 sm:space-y-6">
        {renderSettingsTab(activeTab)}
      </div>
    </div>
  );
}
