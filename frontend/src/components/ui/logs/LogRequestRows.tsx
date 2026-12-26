import React from 'react';
import { useTranslations, useMessages } from 'next-intl';
import type { LogEntry, LogMeta, Variant } from './logTypes';
import {
  resolveCategoryTranslation,
  resolveResourceDisplays,
  formatReason,
} from './logHelpers';
import { InfoRow } from './LogMetaViewer';

interface LogRequestRowsProps {
  log: LogEntry;
  variant: Variant;
  meta: LogMeta;
  isStaff: boolean;
  isSystem: boolean;
  performedByValue: string;
  canShowSession: boolean;
  sessionIdValue: string | null | undefined;
  ipDisplay: string | null;
  locationDisplay: string | null;
  uaDisplay: string | null;
  isBanAction: boolean;
  isSuspendAction: boolean;
  targetUserHeading: string;
}

export function LogRequestRows({
  log,
  variant,
  meta,
  isStaff,
  isSystem,
  performedByValue,
  canShowSession,
  sessionIdValue,
  ipDisplay,
  locationDisplay,
  uaDisplay,
  isBanAction,
  isSuspendAction,
  targetUserHeading,
}: LogRequestRowsProps) {
  const t = useTranslations('UI');
  const tCommon = useTranslations('Common');
  const messages = useMessages() as Record<string, unknown> | undefined;
  const uiMessages = messages?.UI as Record<string, unknown> | undefined;
  const reasonsMessages = (messages?.ActivityLog as Record<string, unknown> | undefined)?.reasons as
    | Record<string, unknown>
    | undefined;

  const statusCode = log.statusCode ?? meta.statusCode;
  const {
    serverId,
    serverName,
    ticketId,
    ticketTitle,
    planDisplay,
    itemDisplay,
    codeDisplay,
  } = resolveResourceDisplays(log, meta);
  const targetUserName = (meta.targetUsername || (log.resourceType === 'user' ? meta.targetName : null)) as string | null;
  const targetUserLabel = log.targetUserId
    ? (targetUserName ? `${targetUserName} (${log.targetUserId})` : log.targetUserId)
    : null;
  const showDistinctRequestId = Boolean(log.requestId && log.requestId !== log.id);

  return (
    <>
      <InfoRow label={t('requestId')} value={log.id} mono muted copyable />
      {variant === 'admin' && showDistinctRequestId && (
        <InfoRow label={t('traceId')} value={log.requestId} mono muted copyable />
      )}
      {variant === 'admin' ? (
        (log.actorUsername || log.actorId) && (
          <InfoRow
            label={tCommon('performedBy')}
            value={log.actorUsername || String(log.actorId)}
          />
        )
      ) : isStaff ? (
        <InfoRow label={tCommon('performedBy')} value={performedByValue} />
      ) : isSystem ? (
        <InfoRow label={tCommon('performedBy')} value={tCommon('system')} />
      ) : null}
      {variant === 'admin' && log.actorId && log.actorId !== 'system' && (
        <InfoRow label={t('actorId')} value={log.actorId} mono muted copyable />
      )}
      {variant === 'admin' && targetUserLabel && (
        <InfoRow label={targetUserHeading} value={targetUserLabel} mono muted copyable />
      )}
      {canShowSession && (
        <InfoRow label={t('sessionId')} value={sessionIdValue} mono muted copyable />
      )}
      {ipDisplay && <InfoRow label={t('ipAddress')} value={ipDisplay} mono copyable />}
      {locationDisplay && <InfoRow label={tCommon('location')} value={locationDisplay} />}
      {uaDisplay && <InfoRow label={t('device')} value={uaDisplay} />}
      {serverName && <InfoRow label={tCommon('server')} value={serverName} />}
      {serverId && <InfoRow label={t('serverId')} value={serverId} mono muted copyable />}
      {ticketTitle && <InfoRow label={tCommon('ticket')} value={ticketTitle} />}
      {ticketId && <InfoRow label={t('ticketId')} value={ticketId} mono muted copyable />}
      {planDisplay && <InfoRow label={tCommon('plan')} value={planDisplay} />}
      {itemDisplay && <InfoRow label={tCommon('item')} value={itemDisplay} />}
      {codeDisplay && <InfoRow label={tCommon('code')} value={codeDisplay} mono copyable />}
      {log.category && (
        <InfoRow
          label={t('category')}
          value={resolveCategoryTranslation(log.category, uiMessages)}
        />
      )}
      {variant === 'admin' && log.severity && (
        <InfoRow label={t('severity')} value={String(log.severity).toUpperCase()} mono />
      )}
      {variant === 'admin' && log.method && <InfoRow label={t('method')} value={log.method} />}
      {variant === 'admin' && log.path && (
        <InfoRow label={t('path')} value={log.path} mono muted />
      )}
      {variant === 'admin' && log.resourceType && !serverId && !ticketId && !targetUserLabel && (
        <InfoRow
          label={log.resourceType === 'user' ? targetUserHeading : t('resource')}
          value={
            log.resourceId
              ? meta.targetName
                ? `${meta.targetName} (${log.resourceId})`
                : log.resourceId
              : log.resourceType
          }
          mono
          muted
          copyable={Boolean(log.resourceId)}
        />
      )}
      {variant === 'admin' && statusCode != null && (
        <div className="flex justify-between items-start gap-4 py-[7px] border-b border-foreground/[0.04] last:border-0">
          <span className="text-[9px] uppercase tracking-[0.1em] text-foreground/45 shrink-0 pt-px">
            {t('statusCode')}
          </span>
          <span
            className={`font-mono text-[11px] ${
              statusCode >= 400 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {statusCode}
          </span>
        </div>
      )}
      {variant === 'admin' && log.durationMs != null && (
        <InfoRow label={t('duration')} value={`${log.durationMs} ms`} mono />
      )}
      {meta.reason && !isBanAction && !isSuspendAction && (
        <InfoRow
          label={tCommon('reason')}
          value={formatReason(meta.reason as string, reasonsMessages)}
        />
      )}
    </>
  );
}
