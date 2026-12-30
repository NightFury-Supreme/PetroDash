import React from 'react';
import { useTranslations, useFormatter, useMessages } from 'next-intl';
import type { LogEntry, LogMeta, Variant } from './logTypes';
import {
  META_SYSTEM_KEYS,
  cleanIp,
  parseUserAgent,
  resolveStaffPerformedBy,
  formatReason,
  formatBanDuration,
  formatSuspendDuration,
} from './logHelpers';
import {
  SectionHeading,
  InfoRow,
  DiffViewer,
  CreatedViewer,
  MetaViewer,
} from './LogMetaViewer';
import { StatusBadge } from './LogStatusBadge';
import { ActionCell } from './LogActionCell';
import { LogRequestRows } from './LogRequestRows';

export { StatusBadge, ActionCell };

export function ExpandedPanel({
  log,
  variant,
  meta,
}: {
  log: LogEntry;
  variant: Variant;
  meta: LogMeta;
}) {
  const t = useTranslations('UI');
  const tCommon = useTranslations('Common');
  const format = useFormatter();
  const messages = useMessages() as Record<string, unknown> | undefined;
  const reasonsMessages = (messages?.ActivityLog as Record<string, unknown> | undefined)?.reasons as
    | Record<string, unknown>
    | undefined;

  const hasChanges = meta.changes != null && Object.keys(meta.changes).length > 0;
  const hasChangedLegacy = meta.changed != null && Object.keys(meta.changed).length > 0;
  const hasCreated = meta.created != null && Object.keys(meta.created).length > 0;

  const rawMeta = Object.fromEntries(
    Object.entries(meta).filter(([k, v]) => {
      if (META_SYSTEM_KEYS.has(k)) return false;
      if (k === 'emailOrUsername' && (v === meta.username || v === meta.email)) return false;
      return true;
    })
  );
  const hasRawMeta = Object.keys(rawMeta).length > 0;

  const isStaff = log.actorType === 'staff';
  const isSystem = log.actorType === 'system';
  const isSelf = log.actorType === 'self';
  const performedByValue = resolveStaffPerformedBy(log, meta, tCommon);

  const ip = cleanIp((log.ip ?? meta.ip) as string | null | undefined);
  const canShowNetwork = variant === 'admin' || isSelf;
  const ipDisplay = canShowNetwork && ip ? ip : null;
  const canShowSession =
    variant === 'admin'
      ? Boolean(log.sessionId || meta.sessionId)
      : Boolean(isSelf && (log.sessionId || meta.sessionId));
  const sessionIdValue = (log.sessionId ?? meta.sessionId) as string | null | undefined;
  const uaDisplay =
    canShowNetwork && (log.userAgent || meta.userAgent)
      ? parseUserAgent((log.userAgent ?? meta.userAgent) as string, tCommon('unknown'))
      : null;
  const rawLocation = (log.location || meta.location) as string | null | undefined;
  const isLocalOrUnknown = !rawLocation || rawLocation === 'Unknown Location';
  const locationDisplay = canShowNetwork && !isLocalOrUnknown ? rawLocation : null;

  const isBanAction = log.action === 'admin.user.ban';
  const isUnbanAction = log.action === 'admin.user.unban';
  const isSuspendAction =
    log.action === 'server.suspend' ||
    log.action === 'admin.server.suspend' ||
    log.action === 'server.compliance.suspended';

  const banDuration = isBanAction ? formatBanDuration(meta, tCommon) : null;
  const banUntilDate = isBanAction && meta.banUntil ? new Date(meta.banUntil as string) : null;
  const banUntilFormatted =
    banUntilDate && !Number.isNaN(banUntilDate.getTime())
      ? format.dateTime(banUntilDate, { dateStyle: 'medium', timeStyle: 'short' })
      : null;
  const suspendDuration = isSuspendAction
    ? formatSuspendDuration(meta, log.createdAt, tCommon)
    : null;
  const suspendUntilDate = isSuspendAction && meta.suspendedUntil ? new Date(meta.suspendedUntil as string) : null;
  const suspendUntilFormatted =
    suspendUntilDate && !Number.isNaN(suspendUntilDate.getTime())
      ? format.dateTime(suspendUntilDate, { dateStyle: 'medium', timeStyle: 'short' })
      : null;

  const suspensionHeading = tCommon.has('suspensionDetails')
    ? tCommon('suspensionDetails')
    : (t.has('suspensionDetails') ? t('suspensionDetails') : 'Suspension Details');
  const banHeading = tCommon.has('banDetails')
    ? tCommon('banDetails')
    : (t.has('banDetails') ? t('banDetails') : 'Ban Details');
  const targetUserHeading = tCommon.has('targetUser')
    ? tCommon('targetUser')
    : (t.has('targetUser') ? t('targetUser') : 'Target User');

  return (
    <div className="px-4 sm:px-5 pt-3 pb-5 sm:pb-6 border-t border-foreground/[0.04] overflow-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-14 gap-y-5 w-full min-w-0">
        <div>
          <SectionHeading>{t('requestInformation')}</SectionHeading>
          <LogRequestRows
            log={log}
            variant={variant}
            meta={meta}
            isStaff={isStaff}
            isSystem={isSystem}
            performedByValue={performedByValue}
            canShowSession={canShowSession}
            sessionIdValue={sessionIdValue}
            ipDisplay={ipDisplay}
            locationDisplay={locationDisplay}
            uaDisplay={uaDisplay}
            isBanAction={isBanAction}
            isSuspendAction={isSuspendAction}
            targetUserHeading={targetUserHeading}
          />

          {(isBanAction || isUnbanAction) && (meta.targetUsername || meta.targetEmail) && (
            <>
              <SectionHeading className="mt-4">{targetUserHeading}</SectionHeading>
              {meta.targetUsername && (
                <InfoRow label={tCommon('username')} value={meta.targetUsername as string} />
              )}
              {meta.targetEmail && (
                <InfoRow label={tCommon('email')} value={meta.targetEmail as string} muted />
              )}
            </>
          )}

          {isBanAction && (
            <>
              <SectionHeading className="mt-4">{banHeading}</SectionHeading>
              {meta.reason && (
                <InfoRow label={tCommon('reason')} value={formatReason(meta.reason as string, reasonsMessages)} />
              )}
              {banDuration && <InfoRow label={tCommon('duration')} value={banDuration} />}
              {banUntilFormatted && <InfoRow label={tCommon('expiresAt')} value={banUntilFormatted} />}
            </>
          )}

          {isSuspendAction && (
            <>
              <SectionHeading className="mt-4">{suspensionHeading}</SectionHeading>
              {meta.reason && (
                <InfoRow label={tCommon('reason')} value={formatReason(meta.reason as string, reasonsMessages)} />
              )}
              {suspendDuration && <InfoRow label={tCommon('duration')} value={suspendDuration} />}
              {suspendUntilFormatted && <InfoRow label={tCommon('expiresAt')} value={suspendUntilFormatted} />}
            </>
          )}
        </div>

        <div className="space-y-5 min-w-0">
          {hasChanges && (
            <div>
              <SectionHeading>{t('valueChanges')}</SectionHeading>
              <DiffViewer data={meta.changes as Record<string, unknown>} tCommon={tCommon} />
            </div>
          )}
          {hasChangedLegacy && (
            <div>
              <SectionHeading>{t('changed')}</SectionHeading>
              <DiffViewer data={meta.changed as Record<string, unknown>} tCommon={tCommon} />
            </div>
          )}
          {hasCreated && (
            <div>
              <SectionHeading>{t('created')}</SectionHeading>
              <CreatedViewer data={meta.created as Record<string, unknown>} tCommon={tCommon} />
            </div>
          )}
          {hasRawMeta && (
            <div>
              <SectionHeading>{t('additionalInfo')}</SectionHeading>
              <MetaViewer data={rawMeta} tCommon={tCommon} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
