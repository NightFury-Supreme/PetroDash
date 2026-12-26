import { SUBUSER_PERMISSION_GROUPS } from '@/hooks/server/manage';
import type { ServerAccess } from '@/hooks/server/manage';

export type GroupAccessLevel = 'none' | 'read' | 'all' | 'custom';

export const GROUP_READ_PERMS: Record<string, string[]> = {
  control: ['control.console'],
  file: ['file.read', 'file.read-content'],
  backup: ['backup.read', 'backup.download'],
  database: ['database.read'],
  allocation: ['allocation.read'],
  startup: ['startup.read'],
  schedule: ['schedule.read'],
  user: ['user.read'],
  settings: [],
  activity: ['activity.read'],
};

export const ALL_SUBUSER_PERMISSIONS: string[] = Object.values(SUBUSER_PERMISSION_GROUPS).flat();

export const READ_ONLY_PERMISSIONS: string[] = Object.values(GROUP_READ_PERMS).flat();

const TOKEN_LABELS: Record<string, string> = {
  sftp: 'SFTP',
  'read-content': 'Read Content',
  view_password: 'View Password',
  'docker-image': 'Docker Image',
};

export function hasServerPermission(access: ServerAccess | undefined, required?: string | string[] | null): boolean {
  if (!required) return true;
  if (!access) return true;
  if (access.role === 'owner' || access.role === 'admin' || access.permissions.includes('*')) return true;
  if (Array.isArray(required)) {
    return required.some((perm) => access.permissions.includes(perm));
  }
  return access.permissions.includes(required);
}

export function isServerOwnerOrAdmin(access: ServerAccess | undefined): boolean {
  if (!access) return true;
  return access.role === 'owner' || access.role === 'admin' || access.permissions.includes('*');
}

export function getPermissionDescKey(perm: string): string {
  return perm.replace(/\./g, '_');
}

export function formatPermissionLabel(perm: string): string {
  const leaf = perm.split('.').slice(1).join('.') || perm;
  if (TOKEN_LABELS[leaf]) return TOKEN_LABELS[leaf];
  return leaf
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function sameSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((item) => set.has(item));
}

export function getGroupAccessLevel(group: string, selected: string[]): GroupAccessLevel {
  const groupPerms = SUBUSER_PERMISSION_GROUPS[group] || [];
  const chosen = groupPerms.filter((p) => selected.includes(p));
  if (chosen.length === 0) return 'none';
  if (chosen.length === groupPerms.length) return 'all';
  const readPerms = GROUP_READ_PERMS[group] || [];
  if (readPerms.length > 0 && sameSet(chosen, readPerms)) return 'read';
  return 'custom';
}

export function applyGroupAccessLevel(
  group: string,
  current: string[],
  level: Exclude<GroupAccessLevel, 'custom'>
): string[] {
  const groupPerms = SUBUSER_PERMISSION_GROUPS[group] || [];
  const groupSet = new Set(groupPerms);
  const rest = current.filter((p) => !groupSet.has(p));
  if (level === 'none') return rest;
  if (level === 'all') return [...rest, ...groupPerms];
  const readPerms = GROUP_READ_PERMS[group] || [];
  return [...rest, ...readPerms];
}
