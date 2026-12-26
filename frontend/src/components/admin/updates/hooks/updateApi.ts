import { fetchWithRetry } from "@/utils/fetchWithRetry";

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  isUpdateAvailable: boolean;
  releaseNotes: string;
  publishedAt: string;
  releaseUrl: string;
  checkedAt?: string;
  fullDownloadUrl?: string;
  fullPackageSize?: number;
  fullPackageName?: string;
}

export type UpdatePhase = 'idle' | 'queued' | 'running' | 'completed' | 'failed';

export interface UpdateProgress {
  status: UpdatePhase;
  step: string;
  progress: number;
  message: string;
  requestId: string | null;
  targetVersion: string | null;
  fromVersion: string | null;
  source: string | null;
  requestedBy: string | null;
  requestedAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  updatedAt: string | null;
  error: string | null;
  logTail: string | null;
}

export interface UpdateRequestInfo {
  id: string | null;
  targetVersion: string | null;
  fromVersion: string | null;
  source: string | null;
  requestedBy: string | null;
  requestedAt: string | null;
}

export interface WorkerStatus {
  online: boolean;
  lastSeenAt: string | null;
  pid: number | null;
  hostname: string | null;
}

export interface UpdateSettings {
  autoUpdateEnabled: boolean;
  lastCheckAt: string | null;
  lastAutoUpdateAt: string | null;
  lastAutoUpdateVersion: string;
}

export interface UpdateSystemStatus {
  currentVersion: string;
  worker: WorkerStatus;
  pendingRequest: UpdateRequestInfo | null;
  processingRequest?: UpdateRequestInfo | null;
  update: UpdateProgress;
  settings: UpdateSettings;
}

type ApiError = Error & { code?: string };

export function getUpdateErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  if (err instanceof Error) return err.message;
  return 'ERR_UNKNOWN';
}

export async function updateApiFetch<T>(path: string, token: string | null, init?: RequestInit): Promise<T> {
  const response = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}${path}`, {
    ...init,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (!response.ok) {
    const errData = (await response.json().catch(() => ({}))) as { error?: string; code?: string; message?: string };
    const err = new Error(errData.message || errData.error || errData.code || 'ERR_UPDATES_REQUEST_FAILED') as ApiError;
    err.code = errData.error || errData.code || 'ERR_UPDATES_REQUEST_FAILED';
    throw err;
  }

  return (await response.json().catch(() => null)) as T;
}
