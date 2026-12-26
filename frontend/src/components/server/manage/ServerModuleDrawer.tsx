'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Drawer } from '@/components/ui/Drawer';
import type { ServerClientDetails, ServerManageMode } from '@/hooks/server/manage';
import { ServerBackupsTab } from './ServerBackupsTab';
import { ServerDatabasesTab } from './ServerDatabasesTab';
import { ServerNetworkTab } from './ServerNetworkTab';
import { ServerStartupTab } from './ServerStartupTab';
import { ServerSchedulesTab } from './ServerSchedulesTab';
import { ServerUsersTab } from './ServerUsersTab';
import { ServerSftpTab } from './ServerSftpTab';
import { hasServerPermission } from './subuserPermissions';

export type ServerManageModuleKey =
  | 'backups'
  | 'databases'
  | 'network'
  | 'startup'
  | 'schedules'
  | 'users'
  | 'sftp';

interface ServerModuleDrawerProps {
  activeModule: ServerManageModuleKey | null;
  mode: ServerManageMode;
  serverId: string;
  details: ServerClientDetails;
  actionsDisabled: boolean;
  onClose: () => void;
  onRefreshDetails: () => Promise<void>;
}

export function ServerModuleDrawer({
  activeModule,
  mode,
  serverId,
  details,
  actionsDisabled,
  onClose,
  onRefreshDetails,
}: ServerModuleDrawerProps) {
  const t = useTranslations('ServerManage');
  const [footerEl, setFooterEl] = useState<HTMLDivElement | null>(null);
  const title = activeModule ? t(`tabs.${activeModule}`) : '';
  const subtitle = activeModule ? t(`moduleSubtitles.${activeModule}`) : undefined;
  const hasFooter = Boolean(activeModule && activeModule !== 'startup');
  const access = details.access;

  return (
    <Drawer
      isOpen={Boolean(activeModule)}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      zIndex="z-[90]"
      footer={hasFooter ? <div ref={setFooterEl} className="w-full" /> : undefined}
    >
      <div>
        {activeModule === 'backups' && hasServerPermission(access, 'backup.read') && (
          <ServerBackupsTab
            mode={mode}
            serverId={serverId}
            access={access}
            actionsDisabled={actionsDisabled}
            limit={details.featureLimits.backups}
            footerTarget={footerEl}
          />
        )}
        {activeModule === 'databases' && hasServerPermission(access, 'database.read') && (
          <ServerDatabasesTab
            mode={mode}
            serverId={serverId}
            access={access}
            actionsDisabled={actionsDisabled}
            limit={details.featureLimits.databases}
            footerTarget={footerEl}
          />
        )}
        {activeModule === 'network' && hasServerPermission(access, 'allocation.read') && (
          <ServerNetworkTab
            mode={mode}
            serverId={serverId}
            access={access}
            actionsDisabled={actionsDisabled}
            limit={details.featureLimits.allocations}
            footerTarget={footerEl}
          />
        )}
        {activeModule === 'startup' && hasServerPermission(access, 'startup.read') && (
          <ServerStartupTab
            mode={mode}
            serverId={serverId}
            details={details}
            actionsDisabled={actionsDisabled}
            onRefreshDetails={onRefreshDetails}
          />
        )}
        {activeModule === 'schedules' && hasServerPermission(access, 'schedule.read') && (
          <ServerSchedulesTab mode={mode} serverId={serverId} access={access} actionsDisabled={actionsDisabled} footerTarget={footerEl} />
        )}
        {activeModule === 'users' && hasServerPermission(access, 'user.read') && (
          <ServerUsersTab mode={mode} serverId={serverId} access={access} actionsDisabled={actionsDisabled} footerTarget={footerEl} />
        )}
        {activeModule === 'sftp' && hasServerPermission(access, 'file.sftp') && (
          <ServerSftpTab mode={mode} details={details} footerTarget={footerEl} />
        )}
      </div>
    </Drawer>
  );
}
