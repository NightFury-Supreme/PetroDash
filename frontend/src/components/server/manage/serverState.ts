export function getServerPowerBadge(
  currentState: string,
  t: (key: string) => string
): { label: string; status: 'online' | 'starting' | 'offline' } {
  const state = currentState.toLowerCase();
  if (state === 'running' || state === 'online') {
    return { label: t('power.online'), status: 'online' };
  }
  if (state === 'starting') {
    return { label: t('power.starting'), status: 'starting' };
  }
  if (state === 'restarting') {
    return { label: t('power.restarting'), status: 'starting' };
  }
  if (state === 'stopping') {
    return { label: t('power.stopping'), status: 'starting' };
  }
  return { label: t('power.offline'), status: 'offline' };
}

export interface ServerStatusInput {
  status?: string | null;
  powerState?: string | null;
  suspended?: boolean;
  suspensionReason?: string | null;
  unreachable?: boolean;
  queuePosition?: number | null;
  renewal?: {
    enabled?: boolean;
    required?: boolean;
    isExpired?: boolean;
    inGrace?: boolean;
  } | null;
}

export function resolveServerStatusDisplay(
  server: ServerStatusInput,
  labels: {
    suspended: string;
    reinstalling: string;
    creating: string;
    queued: string;
    queuedPos?: string;
    unreachable: string;
    failed?: string;
    active: string;
    renewalGrace?: string;
    renewalExpired?: string;
    renewalSuspended?: string;
  },
  tManage: (key: string) => string
): { status: string; label: string } {
  const s = (server.status || '').toLowerCase();
  if (server.suspended || s === 'suspended') {
    if (server.suspensionReason === 'renewal_expired') {
      return { status: 'expired', label: labels.renewalSuspended || labels.renewalExpired || 'Renewal expired' };
    }
    return { status: 'suspended', label: labels.suspended };
  }
  if (s === 'reinstalling') {
    return { status: 'pending', label: labels.reinstalling };
  }
  if (s === 'queued') {
    return { status: 'pending', label: labels.queuedPos || labels.queued };
  }
  if (s === 'creating') {
    return { status: 'pending', label: labels.creating };
  }
  if (s === 'error' && labels.failed) {
    return { status: 'error', label: labels.failed };
  }
  if (server.unreachable || s === 'unreachable' || s === 'error') {
    return { status: 'error', label: labels.unreachable };
  }
  if (server.renewal?.required && server.renewal?.isExpired) {
    return {
      status: 'error',
      label: server.renewal.inGrace
        ? (labels.renewalGrace || 'Renew now')
        : (labels.renewalExpired || 'Renewal needed'),
    };
  }
  if (server.powerState) {
    return getServerPowerBadge(server.powerState, tManage);
  }
  return { status: 'active', label: labels.active };
}
