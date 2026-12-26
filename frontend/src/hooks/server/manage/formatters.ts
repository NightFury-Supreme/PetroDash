const ANSI_PATTERN = /\u001B\[[0-9;?]*[ -/]*[@-~]/g;

export function stripAnsi(text: string): string {
  return text.replace(ANSI_PATTERN, '');
}

export function formatBytes(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (safe < 1024) return `${safe} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = safe / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[unitIndex]}`;
}

export type UploadProgressStatus = 'queued' | 'uploading' | 'paused' | 'cancelled' | 'done' | 'failed';

export interface UploadProgressEntry {
  file: { size: number };
  status: UploadProgressStatus;
  loadedBytes: number;
}

export interface UploadProgressSummary {
  totalBytes: number;
  loadedBytes: number;
  overallPercent: number;
  doneCount: number;
  failedCount: number;
  cancelledCount: number;
  pausedCount: number;
  activeCount: number;
  finishedCount: number;
  allFinished: boolean;
  allSucceeded: boolean;
}

export function summarizeUploadProgress(items: readonly UploadProgressEntry[]): UploadProgressSummary {
  let doneCount = 0;
  let failedCount = 0;
  let cancelledCount = 0;
  let pausedCount = 0;
  let activeCount = 0;
  let totalBytes = 0;
  let loadedBytes = 0;

  for (const item of items) {
    const fileSize = Math.max(0, Number.isFinite(item.file.size) ? item.file.size : 0);
    totalBytes += fileSize;
    if (item.status === 'done') {
      doneCount += 1;
      loadedBytes += fileSize;
    } else if (item.status === 'failed') {
      failedCount += 1;
      loadedBytes += fileSize;
    } else if (item.status === 'cancelled') {
      cancelledCount += 1;
      loadedBytes += fileSize;
    } else {
      activeCount += 1;
      if (item.status === 'paused') pausedCount += 1;
      const safeLoaded = Number.isFinite(item.loadedBytes) ? Math.max(0, item.loadedBytes) : 0;
      loadedBytes += Math.min(fileSize, safeLoaded);
    }
  }

  const finishedCount = items.length - activeCount;
  const allFinished = items.length > 0 && activeCount === 0;
  const allSucceeded = allFinished && failedCount === 0 && cancelledCount === 0;
  const overallPercent = totalBytes > 0
    ? Math.min(100, Math.round((loadedBytes / totalBytes) * 100))
    : allFinished
      ? 100
      : 0;

  return {
    totalBytes,
    loadedBytes,
    overallPercent,
    doneCount,
    failedCount,
    cancelledCount,
    pausedCount,
    activeCount,
    finishedCount,
    allFinished,
    allSucceeded,
  };
}

export function formatUptime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function joinServerPath(directory: string, name: string): string {
  const cleanDir = directory === '/' ? '' : directory.replace(/\/+$/, '');
  const cleanName = name.replace(/^\/+/, '');
  return `${cleanDir}/${cleanName}` || '/';
}

export function parentServerPath(directory: string): string {
  const clean = directory.replace(/\/+$/, '');
  if (!clean || clean === '/') return '/';
  const idx = clean.lastIndexOf('/');
  return idx <= 0 ? '/' : clean.slice(0, idx);
}

export function isArchiveFile(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower.endsWith('.zip') ||
    lower.endsWith('.tar.gz') ||
    lower.endsWith('.tgz') ||
    lower.endsWith('.tar') ||
    lower.endsWith('.gz')
  );
}

export const SUBUSER_PERMISSION_GROUPS: Record<string, string[]> = {
  control: ['control.console', 'control.start', 'control.stop', 'control.restart'],
  file: ['file.read', 'file.read-content', 'file.create', 'file.update', 'file.delete', 'file.archive', 'file.sftp'],
  backup: ['backup.read', 'backup.create', 'backup.download', 'backup.restore', 'backup.delete'],
  database: ['database.read', 'database.create', 'database.update', 'database.delete', 'database.view_password'],
  allocation: ['allocation.read', 'allocation.create', 'allocation.update', 'allocation.delete'],
  startup: ['startup.read', 'startup.update', 'startup.docker-image'],
  schedule: ['schedule.read', 'schedule.create', 'schedule.update', 'schedule.delete'],
  user: ['user.read', 'user.create', 'user.update', 'user.delete'],
  settings: ['settings.rename', 'settings.reinstall'],
  activity: ['activity.read'],
};
