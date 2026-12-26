import { resolveServerStatusDisplay } from '@/components/server/manage/serverState';
import type { ServerInfo } from './types';

export type ServerSortKey =
  | 'name'
  | 'node'
  | 'egg'
  | 'status'
  | 'renewal'
  | 'cpu'
  | 'memory'
  | 'disk';

export type SortDirection = 'asc' | 'desc';

export interface ServerSortState {
  key: ServerSortKey;
  dir: SortDirection;
}

export interface ServerSortLabels {
  unknown: string;
  suspended: string;
  reinstalling: string;
  creating: string;
  queued: string;
  unreachable: string;
  active: string;
  renewalGrace: string;
  renewalExpired: string;
  queuedPos: (pos: number) => string;
}

function getRenewalTimestamp(server: ServerInfo): number | null {
  if (!server.renewal?.enabled || server.renewal.exempt || !server.renewal.expiresAt) {
    return null;
  }
  const time = new Date(server.renewal.expiresAt).getTime();
  return Number.isFinite(time) ? time : null;
}

function getStatusLabel(
  server: ServerInfo,
  labels: ServerSortLabels,
  tManage: (key: string) => string
): string {
  return resolveServerStatusDisplay(
    server,
    {
      suspended: labels.suspended,
      reinstalling: labels.reinstalling,
      creating: labels.creating,
      queued: labels.queued,
      queuedPos: server.queuePosition ? labels.queuedPos(server.queuePosition) : undefined,
      unreachable: labels.unreachable,
      active: labels.active,
      renewalGrace: labels.renewalGrace,
      renewalExpired: labels.renewalExpired,
    },
    tManage
  ).label;
}

export function sortServers(
  servers: ServerInfo[],
  sort: ServerSortState | null,
  labels: ServerSortLabels,
  tManage: (key: string) => string
): ServerInfo[] {
  if (!sort) return servers;
  const factor = sort.dir === 'asc' ? 1 : -1;
  return [...servers].sort((a, b) => {
    let cmp = 0;
    switch (sort.key) {
      case 'name':
        cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
        break;
      case 'node':
        cmp = (a.location || labels.unknown).localeCompare(b.location || labels.unknown, undefined, { sensitivity: 'base' });
        break;
      case 'egg':
        cmp = (a.eggName || labels.unknown).localeCompare(b.eggName || labels.unknown, undefined, { sensitivity: 'base' });
        break;
      case 'status':
        cmp = getStatusLabel(a, labels, tManage).localeCompare(getStatusLabel(b, labels, tManage), undefined, { sensitivity: 'base' });
        break;
      case 'renewal': {
        const ta = getRenewalTimestamp(a);
        const tb = getRenewalTimestamp(b);
        if (ta === null && tb === null) cmp = 0;
        else if (ta === null) return 1;
        else if (tb === null) return -1;
        else cmp = ta - tb;
        break;
      }
      case 'cpu':
        cmp = (a.cpu ?? 0) - (b.cpu ?? 0);
        break;
      case 'memory':
        cmp = (a.memory ?? 0) - (b.memory ?? 0);
        break;
      case 'disk':
        cmp = (a.storage ?? 0) - (b.storage ?? 0);
        break;
    }
    if (cmp !== 0) return cmp * factor;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
}
