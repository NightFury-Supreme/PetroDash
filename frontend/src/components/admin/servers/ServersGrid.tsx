'use client';

import React from 'react';
import { ServerCard, UnreachableServerCard, SuspendedServerCard } from '@/components/server';
import type { ServerInfo } from '@/components/dashboard/types';
import type { AdminServer } from './types';

function toServerInfo(server: AdminServer): ServerInfo {
  return {
    id: server.id,
    name: server.name,
    status: server.status,
    location: server.location?.name || '',
    locationFlag: server.location?.flag,
    cpu: server.limits.cpuPercent,
    memory: server.limits.memoryMb,
    storage: server.limits.diskMb,
    url: server.clientUrl || '',
    eggName: server.egg?.name,
    eggIcon: server.egg?.icon,
    backups: server.limits.backups,
    databases: server.limits.databases,
    allocations: server.limits.allocations,
    unreachable: server.unreachable,
    suspended: server.suspended,
    powerState: server.powerState,
    suspensionReason: server.suspensionReason,
    billing: server.billing,
    renewal: server.renewal,
  };
}

interface ServersGridProps {
  servers: AdminServer[];
  onDelete: (id: string, name: string) => void;
  deleting: string | null;
}

export default function ServersGrid({ servers, onDelete, deleting }: ServersGridProps) {
  return (
    <div className="grid gap-6">
      {servers.map((server) => {
        if (server.suspended || server.status?.toLowerCase() === 'suspended') {
          return (
            <SuspendedServerCard
              key={server.id}
              server={toServerInfo(server)}
            />
          );
        }

        if (server.unreachable || server.status?.toLowerCase() === 'unreachable') {
          return (
            <UnreachableServerCard
              key={server.id}
              serverId={server.id}
              serverName={server.name}
              className="h-full"
            />
          );
        }

        return (
          <ServerCard
            key={server.id}
            server={server}
            showOwner={true}
            showActions={true}
            onDelete={() => onDelete(server.id, server.name)}
            deleting={deleting}
            editLink={`/admin/servers/edit/${server.id}`}
            viewOwnerLink={server.userId?.id ? `/admin/users/${server.userId.id}` : undefined}
          />
        );
      })}
    </div>
  );
}

export { ServersGrid };
