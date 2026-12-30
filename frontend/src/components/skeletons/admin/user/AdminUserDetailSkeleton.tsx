'use client';

import React from 'react';
import {
  AdminUserOverviewSkeleton,
  AdminUserResourcesSkeleton,
  AdminUserServersSkeleton,
  AdminUserPlansSkeleton,
  AdminUserReferralsSkeleton,
  AdminUserInvoicesSkeleton,
  AdminUserActivitySkeleton,
  AdminUserSecuritySkeleton,
  AdminUserLinkedAccountsSkeleton,
  AdminUserSessionsSkeleton,
} from './tabs';

const SECTIONS = [
  'overview',
  'resources',
  'servers',
  'plans',
  'referrals',
  'invoices',
  'activity',
  'security',
  'linked',
  'sessions',
] as const;

export type UserDetailSkeletonSection = (typeof SECTIONS)[number] | string;

interface AdminUserDetailSkeletonProps {
  section?: UserDetailSkeletonSection;
}

export function AdminUserDetailSkeleton({
  section = 'overview',
}: AdminUserDetailSkeletonProps) {
  const activeIndex = SECTIONS.indexOf(section as (typeof SECTIONS)[number]);
  const resolvedIndex = activeIndex !== -1 ? activeIndex : 0;

  return (
    <div className="flex flex-col h-full space-y-6">
      <header>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="min-w-0">
            <div className="h-8 w-48 max-w-full bg-surface-strong rounded animate-pulse" />
            <div className="h-4 w-72 max-w-full bg-surface rounded animate-pulse mt-1" />
          </div>
        </div>
      </header>

      <section className="border-b border-foreground/[0.06] pb-5 sm:pb-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
          <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
            <div className="relative shrink-0">
              <div className="h-16 w-16 overflow-hidden rounded-full border border-foreground/[0.06] bg-surface-card animate-pulse" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <div className="h-6 w-32 max-w-full rounded bg-surface-strong animate-pulse" />
                <div className="h-5 w-16 rounded-full bg-surface-card animate-pulse" />
              </div>
              <div className="h-4 w-44 max-w-full rounded bg-surface animate-pulse mt-1" />
              <div className="h-3.5 w-20 rounded bg-surface-card animate-pulse mt-1.5 sm:hidden" />
            </div>
          </div>

          <div className="hidden sm:flex shrink-0 items-center gap-3">
            <div className="h-4 w-4 rounded-full bg-surface-card animate-pulse" />
            <div>
              <div className="h-2.5 w-14 bg-surface rounded animate-pulse" />
              <div className="h-4 w-20 bg-surface-strong rounded animate-pulse mt-1" />
            </div>
          </div>
        </div>
      </section>

      <div className="flex flex-col lg:flex-row gap-4 lg:gap-8 items-start">
        <aside className="w-full lg:w-48 shrink-0 pt-1 flex flex-col lg:min-h-[calc(100vh-12rem)]">
          <div className="lg:sticky lg:top-6 flex-1 flex flex-col">
            <div>
              <div className="mb-2 lg:mb-4">
                <div className="h-3 w-28 bg-surface rounded animate-pulse" />
              </div>

              <nav className="flex flex-row overflow-x-auto gap-1 pb-2 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
                {SECTIONS.map((sec, i) => {
                  const isActive = i === resolvedIndex;
                  return (
                    <div
                      key={sec}
                      className={`flex shrink-0 lg:w-full items-center gap-2.5 lg:gap-3 rounded-lg px-2.5 py-2 ${
                        isActive ? 'bg-surface' : ''
                      }`}
                    >
                      <div
                        className={`h-[17px] w-[17px] shrink-0 rounded animate-pulse ${
                          isActive ? 'bg-surface-strong' : 'bg-surface-card'
                        }`}
                      />
                      <div
                        className={`h-4 w-24 rounded animate-pulse ${
                          isActive ? 'bg-surface-strong' : 'bg-surface-card'
                        }`}
                      />
                    </div>
                  );
                })}
              </nav>

              <div className="mt-3 border-t border-foreground/[0.06] pt-3 mb-2 lg:mt-8 lg:pt-6 lg:mb-4">
                <div className="h-3 w-24 bg-surface rounded animate-pulse" />
              </div>

              <nav className="flex flex-row overflow-x-auto gap-1 pb-2 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
                <div className="flex shrink-0 lg:w-full items-center gap-2.5 lg:gap-3 rounded-lg px-2.5 py-2">
                  <div className="h-[17px] w-[17px] shrink-0 rounded bg-surface-card animate-pulse" />
                  <div className="h-4 w-20 rounded bg-surface-card animate-pulse" />
                </div>
                <div className="flex shrink-0 lg:w-full items-center gap-2.5 lg:gap-3 rounded-lg px-2.5 py-2">
                  <div className="h-[17px] w-[17px] shrink-0 rounded bg-surface-card animate-pulse" />
                  <div className="h-4 w-24 rounded bg-surface-card animate-pulse" />
                </div>
              </nav>
            </div>
          </div>
        </aside>

        <div className="flex-1 w-full min-w-0">
          {section === 'resources' && <AdminUserResourcesSkeleton />}
          {section === 'servers' && <AdminUserServersSkeleton />}
          {section === 'plans' && <AdminUserPlansSkeleton />}
          {section === 'referrals' && <AdminUserReferralsSkeleton />}
          {section === 'invoices' && <AdminUserInvoicesSkeleton />}
          {section === 'activity' && <AdminUserActivitySkeleton />}
          {section === 'security' && <AdminUserSecuritySkeleton />}
          {section === 'linked' && <AdminUserLinkedAccountsSkeleton />}
          {section === 'sessions' && <AdminUserSessionsSkeleton />}
          {(section === 'overview' || !section || activeIndex === -1) && (
            <AdminUserOverviewSkeleton />
          )}
        </div>
      </div>
    </div>
  );
}

export default AdminUserDetailSkeleton;
