import React from 'react';
import {
  OverviewTabSkeleton,
  UsersTabSkeleton,
  InfrastructureTabSkeleton,
  RevenueTabSkeleton,
  SupportTabSkeleton,
} from './dashboard';

export type DashboardTab = 'overview' | 'users' | 'infrastructure' | 'revenue' | 'support';

export interface AdminSkeletonProps {
  tab?: DashboardTab;
}

const TAB_KEYS: DashboardTab[] = ['overview', 'users', 'infrastructure', 'revenue', 'support'];

export function AdminSkeleton({ tab = 'overview' }: AdminSkeletonProps) {
  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen">
      <div className="flex flex-col h-full space-y-6">
        <header>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:flex-nowrap sm:gap-4">
            <div className="contents sm:block sm:min-w-0">
              <div className="order-1 h-7 w-44 sm:w-48 max-w-full bg-surface-strong rounded animate-pulse sm:mb-1.5" />
              <div className="order-3 h-4 w-72 max-w-full bg-surface-card rounded animate-pulse" />
            </div>
            <div className="order-2 w-24 shrink-0">
              <div className="w-full h-8 sm:h-9 bg-surface border border-foreground/[0.06] rounded-lg animate-pulse" />
            </div>
          </div>
        </header>

        <div className="flex flex-col lg:flex-row gap-4 lg:gap-8 items-start">
          <aside className="w-full lg:w-48 shrink-0 pt-1">
            <div className="lg:sticky lg:top-6">
              <div className="mb-2 lg:mb-4">
                <div className="h-[14px] w-[70px] bg-surface-card rounded animate-pulse" />
              </div>
              <nav className="flex flex-row overflow-x-auto gap-1 pb-2 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
                {TAB_KEYS.map((key) => {
                  const isActive = tab === key;
                  return (
                    <div
                      key={key}
                      className={`flex shrink-0 lg:w-full items-center gap-2.5 lg:gap-3 px-2.5 py-2 rounded-lg ${
                        isActive ? 'bg-surface' : 'bg-transparent'
                      }`}
                    >
                      <div
                        className={`w-[17px] h-[17px] rounded animate-pulse shrink-0 ${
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
            </div>
          </aside>

          <div className="flex-1 min-w-0 w-full">
            <div>
              {tab === 'overview' && <OverviewTabSkeleton />}
              {tab === 'users' && <UsersTabSkeleton />}
              {tab === 'infrastructure' && <InfrastructureTabSkeleton />}
              {tab === 'revenue' && <RevenueTabSkeleton />}
              {tab === 'support' && <SupportTabSkeleton />}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default AdminSkeleton;
