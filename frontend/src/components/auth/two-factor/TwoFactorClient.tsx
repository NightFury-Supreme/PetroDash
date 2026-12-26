'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, locales } from '@/i18n/routing';
import { useLocale, useTranslations } from 'next-intl';
import TwoFactorForm from './TwoFactorForm';
import { sanitizeRedirect } from '@/utils/sanitizeRedirect';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { useToast } from '@/components/ui/ToastProvider';
import { AuthSpinner } from '@/components/auth/layout';

interface TwoFactorClientProps {
  tempToken: string;
  oauthCode?: string;
  redirectTo?: string;
}

interface OAuthExchangeResult {
  requires2FA?: boolean;
  token?: string;
  tempToken?: string;
  redirect?: string;
}

export default function TwoFactorClient({ tempToken, oauthCode, redirectTo }: TwoFactorClientProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('Auth');
  const tBackend = useTranslations('BackendErrors');
  const { showError } = useToast();
  const [resolvedTempToken, setResolvedTempToken] = useState(tempToken);
  const [safeRedirect, setSafeRedirect] = useState(() => sanitizeRedirect(redirectTo));
  const [exchanging, setExchanging] = useState(!tempToken && Boolean(oauthCode));
  const exchangedRef = useRef(false);

  const getTargetUrl = useCallback((dest: string) => {
    const hasLocalePrefix = (locales as readonly string[]).some(
      (l) => dest === `/${l}` || dest.startsWith(`/${l}/`)
    );
    if (!hasLocalePrefix && locale && locale !== 'en') {
      return `/${locale}${dest.startsWith('/') ? dest : `/${dest}`}`;
    }
    return dest;
  }, [locale]);

  useEffect(() => {
    if (resolvedTempToken || !oauthCode || exchangedRef.current) return;
    exchangedRef.current = true;

    const exchange = async () => {
      try {
        const res = await fetch(createApiUrl('/api/oauth/exchange'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: oauthCode }),
        });
        const data = (await res.json().catch(() => null)) as OAuthExchangeResult | null;
        if (!res.ok || !data) {
          const code = extractApiErrorCode(data, 'ERR_OAUTH_CODE_INVALID');
          showError(tBackend.has(code) ? tBackend(code) : t('oauthFailed'));
          router.replace('/login');
          return;
        }
        const nextRedirect = sanitizeRedirect(data.redirect || redirectTo);
        setSafeRedirect(nextRedirect);
        if (data.requires2FA && data.tempToken) {
          setResolvedTempToken(data.tempToken);
          setExchanging(false);
          return;
        }
        if (data.token) {
          localStorage.setItem('auth_token', data.token);
          window.dispatchEvent(new Event('user:refresh'));
          window.location.href = getTargetUrl(nextRedirect);
          return;
        }
        showError(t('oauthFailed'));
        router.replace('/login');
      } catch (err) {
        console.error('OAuth 2FA code exchange failed:', err);
        showError(t('oauthFailed'));
        router.replace('/login');
      }
    };

    void exchange();
  }, [resolvedTempToken, oauthCode, redirectTo, router, showError, t, tBackend, getTargetUrl]);

  const handleSuccess = useCallback((token: string) => {
    localStorage.setItem('auth_token', token);
    window.dispatchEvent(new Event('user:refresh'));
    window.location.href = getTargetUrl(safeRedirect);
  }, [getTargetUrl, safeRedirect]);

  const handleBack = useCallback(() => {
    const dest = safeRedirect && safeRedirect !== '/dashboard'
      ? `/login?redirect=${encodeURIComponent(safeRedirect)}`
      : '/login';
    router.replace(dest);
  }, [router, safeRedirect]);

  if (exchanging || !resolvedTempToken) {
    return (
      <div className="flex flex-col items-center justify-center py-10 gap-3 text-sm text-fg-dim">
        <AuthSpinner />
        <span>{t('completingLogin')}</span>
      </div>
    );
  }

  return (
    <TwoFactorForm
      tempToken={resolvedTempToken}
      onSuccess={handleSuccess}
      onBack={handleBack}
    />
  );
}
