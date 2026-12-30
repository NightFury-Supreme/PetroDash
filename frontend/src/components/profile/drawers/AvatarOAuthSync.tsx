'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { DiscordIcon, GoogleIcon } from '@/components/ui';

interface AvatarOAuthSyncProps {
  hasDiscord?: boolean;
  hasGoogle?: boolean;
  syncingProvider: 'discord' | 'google' | null;
  disabled: boolean;
  onSync: (provider: 'discord' | 'google') => void;
}

export function AvatarOAuthSync({
  hasDiscord,
  hasGoogle,
  syncingProvider,
  disabled,
  onSync,
}: AvatarOAuthSyncProps) {
  const t = useTranslations('Profile');

  if (!hasDiscord && !hasGoogle) return null;

  const buttonClass =
    'flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-line-subtle bg-surface-4 px-3.5 text-xs font-medium text-fg-secondary transition-all duration-200 ease-out hover:border-foreground/20 hover:bg-surface-hover hover:text-foreground active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-45';

  return (
    <div className="space-y-3 border-t border-foreground/[0.06] pt-5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
        {t('syncOAuthAvatar')}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        {hasDiscord && (
          <button
            type="button"
            onClick={() => onSync('discord')}
            disabled={disabled}
            className={buttonClass}
          >
            {syncingProvider === 'discord' ? (
              <Loader2 size={14} className="shrink-0 animate-spin text-fg-dim" />
            ) : (
              <DiscordIcon size={15} className="shrink-0 text-[#5865F2]" />
            )}
            <span className="truncate">{t('syncFromDiscord')}</span>
          </button>
        )}
        {hasGoogle && (
          <button
            type="button"
            onClick={() => onSync('google')}
            disabled={disabled}
            className={buttonClass}
          >
            {syncingProvider === 'google' ? (
              <Loader2 size={14} className="shrink-0 animate-spin text-fg-dim" />
            ) : (
              <GoogleIcon size={14} className="shrink-0" />
            )}
            <span className="truncate">{t('syncFromGoogle')}</span>
          </button>
        )}
      </div>
    </div>
  );
}
