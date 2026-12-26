'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { useToast } from '@/components/ui/ToastProvider';
import { useRouter, useSearchParams } from '@/i18n/routing';
import { sanitizeRedirect } from '@/utils/sanitizeRedirect';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';

interface OAuthExchangeResponse {
  requires2FA?: boolean;
  token?: string;
  tempToken?: string;
  redirect?: string;
  discordJoin?: string | null;
}

export function useAuthCallback() {
  const router = useRouter();
  const locale = useLocale();
  const searchParams = useSearchParams();
  const { showError } = useToast();
  const t = useTranslations('Auth');
  const tBackend = useTranslations('BackendErrors');
  const handledRef = useRef(false);
  const [discordJoin, setDiscordJoin] = useState<string | null>(searchParams.get('discord_join'));

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const code = searchParams.get('code') || urlParams?.get('code');
    const error = searchParams.get('error') || urlParams?.get('error');

    if (error) {
      const msg = tBackend.has(error) ? tBackend(error) : t('oauthFailed');
      showError(msg);
      router.replace('/login');
      return;
    }

    if (code) {
      const exchange = async () => {
        try {
          const res = await fetch(createApiUrl('/api/oauth/exchange'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code }),
          });
          const data = (await res.json().catch(() => null)) as OAuthExchangeResponse | null;
          if (!res.ok || !data) {
            const errCode = extractApiErrorCode(data, 'ERR_OAUTH_CODE_INVALID');
            showError(tBackend.has(errCode) ? tBackend(errCode) : t('oauthFailed'));
            router.replace('/login');
            return;
          }

          if (data.discordJoin) setDiscordJoin(data.discordJoin);
          const safeDest = sanitizeRedirect(data.redirect);

          if (data.requires2FA && data.tempToken) {
            const params = new URLSearchParams({ temp_token: data.tempToken });
            if (safeDest && safeDest !== '/dashboard') params.set('redirect', safeDest);
            router.replace(`/2fa?${params.toString()}` as Parameters<typeof router.replace>[0]);
            return;
          }

          if (data.token) {
            localStorage.setItem('auth_token', data.token);
            window.dispatchEvent(new Event('user:refresh'));
            router.replace(safeDest as Parameters<typeof router.replace>[0]);
            return;
          }

          showError(t('noTokenReceived'));
          router.replace('/login');
        } catch (err) {
          console.error('OAuth code exchange failed:', err);
          showError(t('oauthFailed'));
          router.replace('/login');
        }
      };

      void exchange();
      return;
    }

    const token = searchParams.get('token') || urlParams?.get('token');
    const tempToken = searchParams.get('temp_token') || urlParams?.get('temp_token');
    const requires2FA = searchParams.get('requires_2fa') === 'true' || urlParams?.get('requires_2fa') === 'true' || Boolean(tempToken);
    const redirectTo = sanitizeRedirect(searchParams.get('redirect') || urlParams?.get('redirect'));

    if (requires2FA && tempToken) {
      const params = new URLSearchParams({ temp_token: tempToken });
      if (redirectTo && redirectTo !== '/dashboard') params.set('redirect', redirectTo);
      router.replace(`/2fa?${params.toString()}` as Parameters<typeof router.replace>[0]);
      return;
    }

    if (token) {
      try {
        localStorage.setItem('auth_token', token);
        window.dispatchEvent(new Event('user:refresh'));
        router.replace(redirectTo as Parameters<typeof router.replace>[0]);
      } catch (err) {
        console.error('Failed to store auth token:', err);
        showError(t('loginFailed'));
        router.replace('/login');
      }
      return;
    }

    showError(t('noTokenReceived'));
    router.replace('/login');
  }, [searchParams, locale, router, showError, t, tBackend]);

  return { discordJoin };
}
