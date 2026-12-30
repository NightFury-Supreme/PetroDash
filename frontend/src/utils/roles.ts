export type UserRole = 'user' | 'staff' | 'admin';

const STAFF_ALLOWED_ADMIN_PREFIXES = [
  '/admin/users',
  '/admin/servers',
  '/admin/tickets',
  '/admin/logs',
];

export function isAdminRole(role?: string | null): boolean {
  return String(role || '').toLowerCase() === 'admin';
}

export function isStaffRole(role?: string | null): boolean {
  return String(role || '').toLowerCase() === 'staff';
}

export function isStaffOrAdmin(role?: string | null): boolean {
  const normalized = String(role || '').toLowerCase();
  return normalized === 'admin' || normalized === 'staff';
}

export function canAccessAdminPath(pathname: string, role?: string | null): boolean {
  if (!pathname.startsWith('/admin')) return true;
  if (isAdminRole(role)) return true;
  if (!isStaffRole(role)) return false;
  if (pathname === '/admin') return true;
  return STAFF_ALLOWED_ADMIN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function canModerateTargetUser(actorRole?: string | null, targetRole?: string | null): boolean {
  if (isAdminRole(actorRole)) return true;
  return isStaffRole(actorRole) && String(targetRole || 'user').toLowerCase() === 'user';
}
