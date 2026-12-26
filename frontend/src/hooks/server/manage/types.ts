import type { ServerBillingInfo, ServerRenewalInfo } from '@/utils/billing';

export type ServerManageMode = 'member' | 'admin';

export type PowerSignal = 'start' | 'stop' | 'restart' | 'kill';

export type ServerPowerState = 'running' | 'starting' | 'stopping' | 'offline';

export interface ServerRuntimeResources {
  memoryBytes: number;
  cpuAbsolute: number;
  diskBytes: number;
  networkRxBytes: number;
  networkTxBytes: number;
  uptimeMs: number;
}

export interface ServerRuntimeStats {
  serverId: string;
  identifier: string;
  clientApiEnabled: boolean;
  currentState: ServerPowerState | string;
  isSuspended: boolean;
  resources: ServerRuntimeResources;
  fetchedAt: string;
}

export type ServerAccessRole = 'owner' | 'admin' | 'subuser';

export interface ServerAccess {
  role: ServerAccessRole;
  permissions: string[];
}

export interface ServerClientDetails {
  serverId: string;
  identifier: string;
  uuid: string;
  name: string;
  description: string;
  node: string;
  isNodeUnderMaintenance: boolean;
  status: string | null;
  isSuspended: boolean;
  isInstalling: boolean;
  isTransferring: boolean;
  invocation: string;
  dockerImage: string;
  eggFeatures: string[];
  eggName?: string | null;
  eggIcon?: string | null;
  locationName?: string | null;
  locationFlag?: string | null;
  maxUploadBytes?: number | null;
  panelUrl?: string;
  access?: ServerAccess;
  suspensionReason?: string | null;
  billing?: ServerBillingInfo;
  renewal?: ServerRenewalInfo;
  primaryAllocation?: {
    ip: string;
    ipAlias: string | null;
    host: string;
    port: number;
  } | null;
  sftpDetails: {
    ip: string;
    port: number;
  };
  limits: {
    memoryMb: number;
    swapMb: number;
    diskMb: number;
    io: number;
    cpuPercent: number;
    threads: string | null;
    oomDisabled: boolean;
  };
  featureLimits: {
    databases: number;
    allocations: number;
    backups: number;
  };
}

export interface ServerFileEntry {
  name: string;
  mode: string;
  modeBits: string;
  size: number;
  isFile: boolean;
  isSymlink: boolean;
  mimetype: string;
  createdAt: string | null;
  modifiedAt: string | null;
}

export interface ServerBackup {
  uuid: string;
  isSuccessful: boolean;
  isLocked: boolean;
  name: string;
  ignoredFiles: string[];
  checksum: string | null;
  bytes: number;
  createdAt: string | null;
  completedAt: string | null;
}

export interface ServerDatabase {
  id: string;
  host: string;
  port: number;
  name: string;
  username: string;
  connectionsFrom: string;
  maxConnections: number;
  password: string | null;
}

export interface ServerAllocation {
  id: number;
  ip: string;
  ipAlias: string | null;
  port: number;
  notes: string;
  isDefault: boolean;
}

export interface ServerStartupVariable {
  name: string;
  description: string;
  envVariable: string;
  defaultValue: string;
  serverValue: string;
  isEditable: boolean;
  rules: string;
}

export interface ServerStartup {
  startupCommand: string;
  rawStartupCommand: string;
  dockerImages: Record<string, string>;
  variables: ServerStartupVariable[];
}

export interface ServerScheduleTask {
  id: number;
  sequenceId: number;
  action: 'command' | 'power' | 'backup';
  payload: string;
  timeOffset: number;
  isQueued: boolean;
  continueOnFailure: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ServerSchedule {
  id: number;
  name: string;
  cron: {
    dayOfWeek: string;
    dayOfMonth: string;
    month: string;
    hour: string;
    minute: string;
  };
  isActive: boolean;
  isProcessing: boolean;
  onlyWhenOnline: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  tasks: ServerScheduleTask[];
}

export interface ServerSubuser {
  uuid: string;
  username: string;
  email: string;
  image: string;
  twoFactorEnabled: boolean;
  createdAt: string | null;
  permissions: string[];
}

export interface SubuserCandidate {
  identifier: string;
  username: string;
  email: string;
  avatar?: string;
  isOwner?: boolean;
  source: 'dashboard';
}

export interface SubuserBatchResponse {
  invited: ServerSubuser[];
  failed: Array<{ input: string; error: string; code?: string }>;
}

export interface ServerActivityLog {
  id: string;
  event: string;
  action?: string;
  category?: string;
  severity?: 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL' | 'info' | 'warning' | 'error' | 'critical';
  success?: boolean;
  method?: string | null;
  path?: string | null;
  statusCode?: number | null;
  durationMs?: number | null;
  sessionId?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
  targetUserId?: string | null;
  actorId?: string | null;
  actorRole?: string | null;
  actorUsername?: string | null;
  actorType?: 'self' | 'staff' | 'system' | 'user';
  source?: 'dashboard' | 'panel';
  ip: string | null;
  userAgent?: string | null;
  location?: string | null;
  requestId?: string | null;
  isApi: boolean;
  properties: Record<string, unknown>;
  meta?: Record<string, unknown>;
  timestamp: string | null;
  createdAt?: string | null;
  actor: {
    username: string;
    email: string | null;
    role?: string;
  } | null;
}

export interface ActivityPage {
  data: ServerActivityLog[];
  meta: {
    total: number;
    page: number;
    perPage: number;
    totalPages: number;
  };
}
