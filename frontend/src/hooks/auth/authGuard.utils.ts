import { locales } from '@/i18n/routing';

const PUBLIC_PATHS = ['/login', '/register', '/auth/callback', '/forgot', '/2fa', '/join', '/terms', '/privacy'];

export const SHELL_PATHS = [
  '/dashboard',
  '/panel',
  '/shop',
  '/gift',
  '/create',
  '/admin',
  '/server',
  '/referrals',
  '/tickets',
  '/profile',
  '/earn',
];

export const PROTECTED_PATHS = [...SHELL_PATHS, '/plan'];

export const AUTH_PATHS = [
  '/login',
  '/register',
  '/forgot',
  '/verify',
  '/2fa',
  '/auth',
  '/join',
  '/banned',
];

function matchesRoutePrefix(path: string, prefixes: string[]): boolean {
  const clean = stripLocale(path);
  return prefixes.some(
    (p) => clean === p || clean.startsWith(`${p}/`) || (p === '/server' && clean.startsWith('/servers/'))
  );
}

export function isShellPath(path: string): boolean {
  return matchesRoutePrefix(path, SHELL_PATHS);
}

export function isAuthPath(path: string): boolean {
  return matchesRoutePrefix(path, AUTH_PATHS);
}

export function safeSessionSet(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value);
  } catch (err) {
    console.warn(`Failed to set sessionStorage key "${key}":`, err);
  }
}

export function safeSessionRemove(key: string) {
  try {
    sessionStorage.removeItem(key);
  } catch (err) {
    console.warn(`Failed to remove sessionStorage key "${key}":`, err);
  }
}

export function safeLocalStorageRemove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch (err) {
    console.warn(`Failed to remove localStorage key "${key}":`, err);
  }
}

export function clearAuthSession() {
  safeSessionRemove('is_banned');
  safeSessionRemove('ban_reason');
  safeSessionRemove('ban_until');
  safeSessionRemove('ban_username');
  safeSessionRemove('verify_email');
}

export function stripLocale(path: string): string {
  if (!path) return '/';
  const withoutQuery = path.split('?')[0].split('#')[0];
  let normalized = withoutQuery;
  for (const loc of locales) {
    if (normalized === `/${loc}`) {
      normalized = '/';
      break;
    }
    if (normalized.startsWith(`/${loc}/`)) {
      normalized = normalized.slice(loc.length + 1);
      break;
    }
  }
  if (normalized.length > 1 && normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1);
  }
  return normalized || '/';
}

export function isPublicPath(path: string): boolean {
  const clean = stripLocale(path);
  return (
    PUBLIC_PATHS.some((p) => clean === p || clean.startsWith(`${p}/`)) ||
    clean.startsWith('/banned') ||
    clean.startsWith('/verify')
  );
}

export function isProtectedPath(path: string): boolean {
  return matchesRoutePrefix(path, PROTECTED_PATHS);
}
