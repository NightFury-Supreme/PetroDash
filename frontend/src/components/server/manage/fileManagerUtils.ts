import type { ServerFileEntry } from '@/hooks/server/manage';

export type FileSortField = 'name' | 'modified' | 'type' | 'size';
export type FileSortDirection = 'asc' | 'desc';

export function getFileExtension(name: string): string {
  const dotIndex = name.lastIndexOf('.');
  if (dotIndex <= 0 || dotIndex === name.length - 1) return '';
  return name.slice(dotIndex + 1).toLowerCase();
}

export function getFileTypeLabel(
  entry: ServerFileEntry,
  folderLabel: string,
  fileLabel: string
): string {
  if (!entry.isFile) return folderLabel;
  const ext = getFileExtension(entry.name);
  if (!ext) return fileLabel;
  return `${ext.toUpperCase()} ${fileLabel}`;
}

export function formatRelativeTime(raw: string | null, locale: string): string {
  if (!raw) return '—';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return '—';
  const diffSec = Math.round((date.getTime() - Date.now()) / 1000);
  const absSec = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
  if (absSec < 60) return rtf.format(diffSec, 'second');
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute');
  const diffHr = Math.round(diffMin / 60);
  if (Math.abs(diffHr) < 24) return rtf.format(diffHr, 'hour');
  const diffDay = Math.round(diffHr / 24);
  if (Math.abs(diffDay) < 30) return rtf.format(diffDay, 'day');
  const diffMonth = Math.round(diffDay / 30);
  if (Math.abs(diffMonth) < 12) return rtf.format(diffMonth, 'month');
  return rtf.format(Math.round(diffDay / 365), 'year');
}

export function sortFileEntries(
  entries: ServerFileEntry[],
  field: FileSortField,
  direction: FileSortDirection,
  folderLabel: string,
  fileLabel: string
): ServerFileEntry[] {
  const factor = direction === 'asc' ? 1 : -1;
  return [...entries].sort((a, b) => {
    if (a.isFile !== b.isFile) return a.isFile ? 1 : -1;
    let cmp = 0;
    if (field === 'name') {
      cmp = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    } else if (field === 'modified') {
      const ta = a.modifiedAt ? new Date(a.modifiedAt).getTime() : 0;
      const tb = b.modifiedAt ? new Date(b.modifiedAt).getTime() : 0;
      cmp = ta - tb;
    } else if (field === 'type') {
      const typeA = getFileTypeLabel(a, folderLabel, fileLabel);
      const typeB = getFileTypeLabel(b, folderLabel, fileLabel);
      cmp = typeA.localeCompare(typeB) || a.name.localeCompare(b.name, undefined, { numeric: true });
    } else {
      cmp = (a.size - b.size) || a.name.localeCompare(b.name, undefined, { numeric: true });
    }
    return cmp * factor;
  });
}

export function getRelativeMovePath(directory: string, name: string): string {
  const cleanDir = directory === '/' ? '' : directory.replace(/^\/+|\/+$/g, '');
  const cleanName = name.replace(/^\/+/, '');
  return cleanDir ? `${cleanDir}/${cleanName}` : cleanName;
}

export function isInvalidMoveTarget(
  sourceDir: string,
  names: string[],
  targetDir: string
): boolean {
  if (sourceDir === targetDir) return true;
  const cleanTarget = targetDir === '/' ? '' : targetDir.replace(/\/+$/, '');
  return names.some((name) => {
    const sourcePath = `/${getRelativeMovePath(sourceDir, name)}`;
    return cleanTarget === sourcePath || cleanTarget.startsWith(`${sourcePath}/`);
  });
}

export function normalizeDirectoryPath(raw: string): string {
  const replaced = String(raw || '').trim().replace(/\\/g, '/');
  if (!replaced || replaced === '/') return '/';
  const resolved: string[] = [];
  for (const part of replaced.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      resolved.pop();
      continue;
    }
    resolved.push(part);
  }
  return resolved.length === 0 ? '/' : `/${resolved.join('/')}`;
}

function matchWildcard(text: string, pattern: string): boolean {
  let ti = 0;
  let pi = 0;
  let starIdx = -1;
  let matchIdx = 0;

  while (ti < text.length) {
    if (pi < pattern.length && (pattern[pi] === '?' || pattern[pi] === text[ti])) {
      ti += 1;
      pi += 1;
    } else if (pi < pattern.length && pattern[pi] === '*') {
      starIdx = pi;
      matchIdx = ti;
      pi += 1;
    } else if (starIdx !== -1) {
      pi = starIdx + 1;
      matchIdx += 1;
      ti = matchIdx;
    } else {
      return false;
    }
  }

  while (pi < pattern.length && pattern[pi] === '*') pi += 1;
  return pi === pattern.length;
}

export function matchesFileSearch(name: string, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const lower = name.toLowerCase();
  if (needle.includes('*') || needle.includes('?')) {
    return matchWildcard(lower, needle);
  }
  return lower.includes(needle);
}
