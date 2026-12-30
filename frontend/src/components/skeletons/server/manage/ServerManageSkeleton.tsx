import React from 'react';
import type { ServerManageTabKey } from '@/components/server/manage/ServerManageTabNav';
import { ServerManageBannerSkeleton } from './ServerManageBannerSkeleton';
import { ServerPowerBarSkeleton } from './ServerPowerBarSkeleton';
import { ServerManageTabNavSkeleton } from './ServerManageTabNavSkeleton';
import { ServerConsoleSkeleton } from './ServerConsoleSkeleton';
import { ServerFilesSkeleton } from './ServerFilesSkeleton';
import { ServerLogsSkeleton } from './ServerLogsSkeleton';

interface ServerManageSkeletonProps {
  activeTab?: ServerManageTabKey;
}

export function ServerManageSkeleton({ activeTab = 'console' }: ServerManageSkeletonProps) {
  return (
    <div
      className="min-h-screen bg-background p-4 sm:p-6"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="flex flex-col space-y-5 sm:space-y-6">
        <ServerManageBannerSkeleton />
        <ServerPowerBarSkeleton />

        <div className="flex flex-col items-start gap-4 lg:gap-8 lg:flex-row">
          <ServerManageTabNavSkeleton />

          <div className="w-full min-w-0 flex-1">
            {activeTab === 'files' ? (
              <ServerFilesSkeleton />
            ) : activeTab === 'logs' ? (
              <ServerLogsSkeleton />
            ) : (
              <ServerConsoleSkeleton />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ServerManageSkeleton;
