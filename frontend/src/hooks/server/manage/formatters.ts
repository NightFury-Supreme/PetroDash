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
