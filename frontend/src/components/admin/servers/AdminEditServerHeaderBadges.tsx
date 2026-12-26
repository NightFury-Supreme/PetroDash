'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Globe, Egg, ExternalLink } from 'lucide-react';
import { SafeImage } from '@/components/ui';
import { resolveCdnUrl } from '@/utils/cdn';
import { getSafeHttpUrl } from '@/utils/safeUrl';
import type { AdminServer } from './types';

interface AdminEditServerHeaderBadgesProps {
  server: AdminServer;
  isSuspended: boolean;
}

export function AdminEditServerHeaderBadges({
  server,
  isSuspended,
}: AdminEditServerHeaderBadgesProps) {
  const t = useTranslations('admin.servers');
  const safeClientUrl = getSafeHttpUrl(server.clientUrl, false);

  return (
    <div className="flex items-center gap-2.5 text-xs text-fg-dim">
      {server.location?.name && (
        <>
          <span className="inline-flex items-center gap-1.5 text-fg-dim">
            {server.location?.flag ? (
              <SafeImage
                src={resolveCdnUrl(server.location.flag)}
                alt=""
                className="w-3.5 h-3 object-cover rounded-[2px]"
                fallback={<Globe size={13} className="text-fg-dim shrink-0" />}
              />
            ) : (
              <Globe size={13} className="text-fg-dim shrink-0" />
            )}
            <span>{server.location.name}</span>
          </span>
          <span className="text-foreground/20 select-none">|</span>
        </>
      )}

      {server.egg?.name && (
        <>
          <span className="inline-flex items-center gap-1.5 text-fg-dim">
            {server.egg?.icon ? (
              <SafeImage
                src={resolveCdnUrl(server.egg.icon)}
                alt=""
                className="w-3.5 h-3.5 object-contain"
                fallback={<Egg size={13} className="text-fg-dim shrink-0" />}
              />
            ) : (
              <Egg size={13} className="text-fg-dim shrink-0" />
            )}
            <span>{server.egg.name}</span>
          </span>
          <span className="text-foreground/20 select-none">|</span>
        </>
      )}

      {isSuspended ? (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
          <span className="h-1.5 w-1.5 rounded-full bg-red-400 shrink-0" />
          {t('suspended')}
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
          {t('active')}
        </span>
      )}

      {safeClientUrl && (
        <>
          <span className="text-foreground/20 select-none">|</span>
          <a
            href={safeClientUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center text-fg-dim hover:text-fg-secondary transition-colors"
            title={t('openServer')}
          >
            <ExternalLink size={13} />
          </a>
        </>
      )}
    </div>
  );
}

