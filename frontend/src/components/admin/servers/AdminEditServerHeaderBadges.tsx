'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Globe, Egg, ExternalLink } from 'lucide-react';
import { SafeImage, StatusIndicator } from '@/components/ui';
import { resolveCdnUrl } from '@/utils/cdn';
import { getSafeHttpUrl } from '@/utils/safeUrl';
import type { AdminServer } from './types';

interface AdminEditServerStatusBadgeProps {
  server: AdminServer;
  isSuspended: boolean;
  isUnreachable: boolean;
}

export function AdminEditServerStatusBadge({
  server,
  isSuspended,
  isUnreachable,
}: AdminEditServerStatusBadgeProps) {
  const t = useTranslations('admin.servers');
  const rawStatus = (server.status || '').toLowerCase();

  if (isSuspended) {
    return <StatusIndicator status="suspended" label={t('suspended')} size="sm" />;
  }
  if (isUnreachable) {
    return <StatusIndicator status="offline" label={t('unreachable')} size="sm" />;
  }
  if (rawStatus === 'creating') {
    return <StatusIndicator status="pending" label={t('creating')} size="sm" />;
  }
  if (rawStatus === 'reinstalling') {
    return <StatusIndicator status="installing" label={t('reinstalling')} size="sm" />;
  }
  return <StatusIndicator status="active" label={t('active')} size="sm" />;
}

interface AdminEditServerMetaProps {
  server: AdminServer;
}

export function AdminEditServerMeta({ server }: AdminEditServerMetaProps) {
  const t = useTranslations('admin.servers');
  const safeClientUrl = getSafeHttpUrl(server.clientUrl, false);
  const shortUuid = server.uuid ? server.uuid.split('-')[0] : null;
  const items: React.ReactNode[] = [];

  if (shortUuid) {
    items.push(
      <span key="uuid" className="font-mono text-[11px] text-fg-subtle">
        {t('uuidSubtitle', { uuid: shortUuid })}
      </span>
    );
  }

  if (server.location?.name) {
    items.push(
      <span key="location" className="inline-flex min-w-0 items-center gap-1.5 text-xs text-fg-dim">
        {server.location?.flag ? (
          <SafeImage
            src={resolveCdnUrl(server.location.flag)}
            alt=""
            className="h-3 w-3.5 shrink-0 rounded-[2px] object-cover"
            fallback={<Globe size={12} className="shrink-0 text-fg-dim" />}
          />
        ) : (
          <Globe size={12} className="shrink-0 text-fg-dim" />
        )}
        <span className="truncate max-w-[140px]">{server.location.name}</span>
      </span>
    );
  }

  if (server.egg?.name) {
    items.push(
      <span key="egg" className="inline-flex min-w-0 items-center gap-1.5 text-xs text-fg-dim">
        {server.egg?.icon ? (
          <SafeImage
            src={resolveCdnUrl(server.egg.icon)}
            alt=""
            className="h-3.5 w-3.5 shrink-0 object-contain"
            fallback={<Egg size={12} className="shrink-0 text-fg-dim" />}
          />
        ) : (
          <Egg size={12} className="shrink-0 text-fg-dim" />
        )}
        <span className="truncate max-w-[140px]">{server.egg.name}</span>
      </span>
    );
  }

  if (safeClientUrl) {
    items.push(
      <a
        key="panel"
        href={safeClientUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-fg-secondary transition-colors hover:text-[#FF5722]"
      >
        <span>{t('openServer')}</span>
        <ExternalLink size={12} className="shrink-0" />
      </a>
    );
  }

  if (items.length === 0) return null;

  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-dim">
      {items.map((item, idx) => (
        <React.Fragment key={idx}>
          {idx > 0 && (
            <span className="select-none text-fg-ghost" aria-hidden="true">
              ·
            </span>
          )}
          {item}
        </React.Fragment>
      ))}
    </div>
  );
}

interface AdminEditServerHeaderBadgesProps {
  server: AdminServer;
  isSuspended: boolean;
}

export function AdminEditServerHeaderBadges({
  server,
  isSuspended,
}: AdminEditServerHeaderBadgesProps) {
  return (
    <AdminEditServerStatusBadge
      server={server}
      isSuspended={isSuspended}
      isUnreachable={Boolean(server.unreachable || server.status?.toLowerCase() === 'unreachable')}
    />
  );
}

