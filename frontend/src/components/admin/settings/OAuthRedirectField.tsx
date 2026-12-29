'use client';

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Check, Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';

const emptySubscribe = () => () => {};

export function useOAuthBaseUrl() {
  const origin = useSyncExternalStore(emptySubscribe, () => window.location.origin, () => '');
  return (process.env.NEXT_PUBLIC_API_BASE || origin).trim().replace(/\/+$/, '');
}

export function useOAuthCallbackUrl(provider: 'discord' | 'google') {
  const base = useOAuthBaseUrl();
  return base ? `${base}/api/oauth/${provider}/callback` : `/api/oauth/${provider}/callback`;
}

interface OAuthRedirectFieldProps {
  provider: 'discord' | 'google';
}

export function OAuthRedirectField({ provider }: OAuthRedirectFieldProps) {
  const t = useTranslations('AdminSettings');
  const callbackUrl = useOAuthCallbackUrl(provider);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setCopied(false);
      }, 1500);
    } catch (err) {
      console.warn('Failed to copy OAuth redirect URI:', err);
    }
  };

  const labelKey = provider === 'discord' ? 'discordRedirectUri' : 'googleRedirectUri';
  const hintKey = provider === 'discord' ? 'configureDiscordRedirect' : 'configureGoogleRedirect';

  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-fg-secondary">{t(labelKey)}</label>
      <div className="flex items-center gap-2 rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-3.5 py-2.5">
        <code className="min-w-0 flex-1 truncate font-mono text-xs text-fg-secondary select-all">
          {callbackUrl}
        </code>
        <button
          type="button"
          onClick={() => void handleCopy()}
          title={copied ? t('copiedUrl') : t('copyUrl')}
          aria-label={copied ? t('copiedUrl') : t('copyUrl')}
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-fg-dim transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
        >
          {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
        </button>
      </div>
      <p className="mt-1.5 text-[11px] text-fg-faint">{t(hintKey)}</p>
    </div>
  );
}
