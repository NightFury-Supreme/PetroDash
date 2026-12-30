'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { usePathname, useRouter } from '@/i18n/routing';
import {
  fetchCurrentUser,
  getCachedUserSync,
  AuthError,
  type UserProfileData,
} from '@/utils/userCache';
import { clearAllClientCaches } from '@/utils/clientCaches';
import { fetchBrandingData, type BrandingInfo } from '@/utils/configCache';
import { canAccessAdminPath } from '@/utils/roles';
import {
  safeSessionSet,
  safeLocalStorageRemove,
  clearAuthSession,
  stripLocale,
  isPublicPath,
  isProtectedPath,
} from './authGuard.utils';

export { stripLocale, isPublicPath, isProtectedPath };

export function useAuthGuard() {
  const router = useRouter();
  const rawPathname = usePathname();
  const pathname = rawPathname || (typeof window !== 'undefined' ? stripLocale(window.location.pathname) : '/');

  const isPublic = isPublicPath(pathname) || !isProtectedPath(pathname);
  const [isValidated, setIsValidated] = useState<boolean>(() => {
    if (isPublic) return true;
    if (typeof window === 'undefined') return false;
    const cached = getCachedUserSync();
    if (cached && typeof cached.id === 'string') {
      if (!canAccessAdminPath(pathname, cached.role)) {
        return false;
      }
      return true;
    }
    return false;
  });

  const [authError, setAuthError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const checkingRef = useRef(false);
  const bypassNextRef = useRef(false);
  const redirectingToRef = useRef<string | null>(null);
  const validatedUserRef = useRef<{
    role?: string;
    emailVerified?: boolean;
  } | null>(null);

  const retryAuth = useCallback(() => {
    setAuthError(null);
    checkingRef.current = false;
    bypassNextRef.current = true;
    setRetryKey((k) => k + 1);
  }, []);

  const buildLoginRedirect = useCallback((targetPath: string) => {
    const clean = stripLocale(targetPath);
    if (isPublicPath(clean) || !isProtectedPath(clean) || clean === '/') return '/login';
    const search = typeof window !== 'undefined' ? window.location.search : '';
    const fullTarget = clean + search;
    return `/login?redirect=${encodeURIComponent(fullTarget)}`;
  }, []);

  useEffect(() => {
    const handleAuthChange = () => {
      validatedUserRef.current = null;
      checkingRef.current = false;
      const cached = getCachedUserSync();
      if (cached && typeof cached.id === 'string') {
        setAuthError(null);
      }
      setIsValidated(
        isPublicPath(pathname) ||
          !isProtectedPath(pathname) ||
          Boolean(cached && typeof cached.id === 'string' && canAccessAdminPath(pathname, cached.role))
      );
    };

    window.addEventListener('user:refresh', handleAuthChange);
    window.addEventListener('storage', handleAuthChange);

    return () => {
      window.removeEventListener('user:refresh', handleAuthChange);
      window.removeEventListener('storage', handleAuthChange);
    };
  }, [pathname]);

  useEffect(() => {
    if (isPublic) {
      if (pathname === '/register' || pathname.startsWith('/join')) {
        const cached = getCachedUserSync();
        if (cached && redirectingToRef.current !== '/dashboard') {
          redirectingToRef.current = '/dashboard';
          router.replace('/dashboard');
        } else if (!cached) {
          redirectingToRef.current = null;
        }
      } else {
        redirectingToRef.current = null;
      }
      return;
    }

    if (checkingRef.current) return;
    checkingRef.current = true;
    const bypassRateLimit = bypassNextRef.current;
    bypassNextRef.current = false;

    (async () => {
      try {
        setAuthError(null);
        let hasToken = false;
        try {
          hasToken = Boolean(typeof window !== 'undefined' && localStorage.getItem('auth_token'));
        } catch (storageErr) {
          console.warn('Failed to read auth token:', storageErr);
        }
        if (!hasToken) {
          setIsValidated(false);
          clearAllClientCaches();
          const loginDest = buildLoginRedirect(pathname);
          if (redirectingToRef.current !== loginDest) {
            redirectingToRef.current = loginDest;
            router.replace(loginDest);
          }
          return;
        }
        let userData: UserProfileData | null = null;
        let brandingData: BrandingInfo | null = null;
        try {
          [userData, brandingData] = await Promise.all([
            fetchCurrentUser({ bypassRateLimit }),
            fetchBrandingData(),
          ]);
        } catch (err: unknown) {
          if (err instanceof AuthError) {
            if (err.status === 403) {
              setIsValidated(false);
              if (redirectingToRef.current !== '/banned') {
                redirectingToRef.current = '/banned';
                router.replace('/banned');
              }
              return;
            }
            if (err.status === 401 || err.status === 404) {
              setIsValidated(false);
              validatedUserRef.current = null;
              safeLocalStorageRemove('auth_token');
              clearAllClientCaches();
              const loginDest = buildLoginRedirect(pathname);
              if (redirectingToRef.current !== loginDest) {
                redirectingToRef.current = loginDest;
                router.replace(loginDest);
              }
              return;
            }
          }
          const code =
            err instanceof AuthError
              ? err.message
              : err instanceof Error && err.message
                ? err.message
                : 'ERR_INTERNAL_SERVER';
          setAuthError(code);
          setIsValidated(false);
          return;
        }

        if (!userData || typeof userData.id !== 'string') {
          setIsValidated(false);
          safeLocalStorageRemove('auth_token');
          clearAllClientCaches();
          const loginDest = buildLoginRedirect(pathname);
          if (redirectingToRef.current !== loginDest) {
            redirectingToRef.current = loginDest;
            router.replace(loginDest);
          }
          return;
        }

        validatedUserRef.current = {
          role: userData.role,
          emailVerified: Boolean(userData.emailVerified),
        };

        if (brandingData?.emailVerification && !userData.emailVerified) {
          setIsValidated(false);
          safeSessionSet('verify_email', userData.email ?? '');
          if (redirectingToRef.current !== '/verify') {
            redirectingToRef.current = '/verify';
            router.replace('/verify');
          }
          return;
        }

        clearAuthSession();

        if (!canAccessAdminPath(pathname, userData?.role)) {
          setIsValidated(false);
          if (redirectingToRef.current !== '/dashboard') {
            redirectingToRef.current = '/dashboard';
            router.replace('/dashboard');
          }
          return;
        }

        redirectingToRef.current = null;
        setIsValidated(true);
      } catch (err) {
        console.error('Auth guard verification failed:', err);
        setAuthError('ERR_INTERNAL_SERVER');
        setIsValidated(false);
      } finally {
        checkingRef.current = false;
      }
    })();
  }, [pathname, router, isPublic, buildLoginRedirect, retryKey]);

  useEffect(() => {
    if (!pathname.startsWith('/banned')) return;
    try {
      const hasBan = Boolean(
        sessionStorage.getItem('is_banned') || sessionStorage.getItem('ban_reason')
      );
      if (!hasBan && redirectingToRef.current !== '/login') {
        const dest = getCachedUserSync() ? '/dashboard' : '/login';
        redirectingToRef.current = dest;
        router.replace(dest);
      }
    } catch (err) {
      console.warn('Failed to inspect ban session state:', err);
      router.replace('/login');
    }
  }, [pathname, router]);

  useEffect(() => {
    if (!pathname.startsWith('/verify')) return;
    try {
      const cached = getCachedUserSync();
      if (!cached && redirectingToRef.current !== '/login') {
        redirectingToRef.current = '/login';
        router.replace('/login');
      }
    } catch (err) {
      console.warn('Failed to inspect verification session state:', err);
      router.replace('/login');
    }
  }, [pathname, router]);

  useEffect(() => {
    const handleAccountBanned = (event: Event) => {
      const customEvent = event as CustomEvent;
      if (customEvent.detail) {
        safeSessionSet('is_banned', 'true');
        if (customEvent.detail.reason)
          safeSessionSet('ban_reason', String(customEvent.detail.reason));
        if (customEvent.detail.until)
          safeSessionSet('ban_until', String(customEvent.detail.until));
        if (customEvent.detail.username)
          safeSessionSet('ban_username', String(customEvent.detail.username));
      }
      setIsValidated(false);
      if (redirectingToRef.current !== '/banned') {
        redirectingToRef.current = '/banned';
        router.replace('/banned');
      }
    };

    window.addEventListener('account:banned', handleAccountBanned);
    return () => window.removeEventListener('account:banned', handleAccountBanned);
  }, [router]);

  return {
    isValidated: isPublic ? true : isValidated,
    isPublic,
    authError: isPublic ? null : authError,
    retryAuth,
  };
}
