"use client";

import React from "react";
import { 
  User, 
  Cpu, 
  Server, 
  CreditCard, 
  Share2, 
  Database, 
  Activity,
  Gavel,
  ShieldCheck, 
  Link2,
  Trash2,
  Laptop
} from "lucide-react";
import { AdminSideItem } from "../AdminSideItem";
import { useTranslations } from "next-intl";

export type UserDetailSection = 
  | 'overview' 
  | 'resources' 
  | 'servers' 
  | 'plans' 
  | 'referrals' 
  | 'invoices' 
  | 'activity'
  | 'security'
  | 'linked'
  | 'sessions';

export interface UserDetailNavProps {
  section: string;
  onSelectSection: (section: string) => void;
  onOpenDeleteDrawer: () => void;
  onOpenBanDrawer: () => void;
  isBanned?: boolean;
  canBan?: boolean;
  canDelete?: boolean;
  canViewSensitiveTabs?: boolean;
}

export function UserDetailNav({
  section,
  onSelectSection,
  onOpenDeleteDrawer,
  onOpenBanDrawer,
  isBanned = false,
  canBan = true,
  canDelete = true,
  canViewSensitiveTabs = true,
}: UserDetailNavProps) {
  const t = useTranslations('admin.users');

  return (
    <aside className="w-full lg:w-48 shrink-0 pt-1 flex flex-col lg:min-h-[calc(100vh-12rem)]">
      <div className="lg:sticky lg:top-6 flex-1 flex flex-col">
        <div>
          <div className="mb-2 lg:mb-4">
            <p className="text-[11px] font-medium uppercase tracking-widest text-fg-faint">
              {t('userManagement')}
            </p>
          </div>
          <nav className="flex flex-row overflow-x-auto gap-1 pb-2 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
            <AdminSideItem
              icon={User}
              label={t('tabOverview')}
              active={section === 'overview'}
              onClick={() => onSelectSection('overview')}
            />
            <AdminSideItem
              icon={Cpu}
              label={t('tabResources')}
              active={section === 'resources'}
              onClick={() => onSelectSection('resources')}
            />
            <AdminSideItem
              icon={Server}
              label={t('tabServers')}
              active={section === 'servers'}
              onClick={() => onSelectSection('servers')}
            />
            <AdminSideItem
              icon={CreditCard}
              label={t('tabPlans')}
              active={section === 'plans'}
              onClick={() => onSelectSection('plans')}
            />
            <AdminSideItem
              icon={Share2}
              label={t('tabReferrals')}
              active={section === 'referrals'}
              onClick={() => onSelectSection('referrals')}
            />
            {canViewSensitiveTabs && (
              <>
                <AdminSideItem
                  icon={Database}
                  label={t('tabInvoices')}
                  active={section === 'invoices'}
                  onClick={() => onSelectSection('invoices')}
                />
                <AdminSideItem
                  icon={Activity}
                  label={t('tabActivity')}
                  active={section === 'activity'}
                  onClick={() => onSelectSection('activity')}
                />
              </>
            )}
            <AdminSideItem
              icon={ShieldCheck}
              label={t('tabSecurity')}
              active={section === 'security'}
              onClick={() => onSelectSection('security')}
            />
            <AdminSideItem
              icon={Link2}
              label={t('tabLinked')}
              active={section === 'linked'}
              onClick={() => onSelectSection('linked')}
            />
            {canViewSensitiveTabs && (
              <AdminSideItem
                icon={Laptop}
                label={t('tabSessions')}
                active={section === 'sessions'}
                onClick={() => onSelectSection('sessions')}
              />
            )}
          </nav>

          {(canBan || canDelete) && (
            <>
              <div className="mt-3 border-t border-line-card pt-3 mb-2 lg:mt-8 lg:pt-6 lg:mb-4">
                <p className="text-[11px] font-medium uppercase tracking-widest text-fg-faint">
                  {t('restrictions')}
                </p>
              </div>
              <nav className="flex flex-row overflow-x-auto gap-1 pb-2 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
                {canBan && (
                  <AdminSideItem
                    icon={isBanned ? ShieldCheck : Gavel}
                    label={isBanned ? t('unbanUser') : t('banUser')}
                    danger={!isBanned}
                    success={isBanned}
                    active={false}
                    onClick={onOpenBanDrawer}
                  />
                )}
                {canDelete && (
                  <AdminSideItem
                    icon={Trash2}
                    label={t('deleteAccount')}
                    danger
                    active={false}
                    onClick={onOpenDeleteDrawer}
                  />
                )}
              </nav>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}

export default UserDetailNav;
