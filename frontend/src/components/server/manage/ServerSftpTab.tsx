'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { Copy, Check, RefreshCw, ExternalLink } from 'lucide-react';
import { ResetPasswordDrawer } from '@/components/panel/ResetPasswordDrawer';
import { RowActionButton } from '@/components/ui/RowActionButton';
import { usePanel } from '@/hooks/panel';
import { useToast } from '@/components/ui/ToastProvider';
import type { ServerClientDetails, ServerManageMode } from '@/hooks/server/manage';
import {
  DRAWER_HEADER_ROW,
  DRAWER_PRIMARY_BTN,
  DRAWER_ROW_ITEM,
  DRAWER_ROW_LIST,
} from './drawerTableStyles';

const SFTP_GRID_COLS = 'sm:grid-cols-[124px_minmax(0,1fr)_48px]';

function formatSftpHost(host: string): string {
  const trimmed = host.trim();
  if (trimmed.includes(':') && !trimmed.startsWith('[')) {
    return `[${trimmed}]`;
  }
  return trimmed;
}

function buildSftpUri(host: string, port: number, username?: string | null): string {
  const safeHost = formatSftpHost(host);
  const auth = username ? `${encodeURIComponent(username)}@` : '';
  return `sftp://${auth}${safeHost}:${port}`;
}

interface ServerSftpTabProps {
  mode: ServerManageMode;
  details: ServerClientDetails;
  footerTarget?: HTMLElement | null;
}

interface CompactSftpRowProps {
  label: string;
  value: string;
  valueTitle?: string;
  action: React.ReactNode;
}

function CompactSftpRow({ label, value, valueTitle, action }: CompactSftpRowProps) {
  return (
    <div className={`${DRAWER_ROW_ITEM} grid-cols-[minmax(0,1fr)_auto] ${SFTP_GRID_COLS} items-center`}>
      <div className="min-w-0">
        <span className="block truncate text-xs font-medium text-foreground/85">{label}</span>
        <span dir="ltr" title={valueTitle} className="mt-1 block truncate font-mono text-xs text-fg-secondary sm:hidden">
          {value}
        </span>
      </div>
      <span dir="ltr" title={valueTitle} className="hidden min-w-0 truncate font-mono text-xs text-fg-secondary sm:block">
        {value}
      </span>
      <div className="flex items-center justify-end">{action}</div>
    </div>
  );
}

export function ServerSftpTab({ mode, details, footerTarget }: ServerSftpTabProps) {
  const t = useTranslations('ServerManage');
  const tCommon = useTranslations('Common');
  const tPanel = useTranslations('Panel');
  const tBackendErrors = useTranslations('BackendErrors');
  const { showSuccess, showError } = useToast();
  const { panelData, password, loading, error, resetting, resetPassword } = usePanel();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const sftpHost = details.sftpDetails.ip;
  const sftpPort = details.sftpDetails.port;
  const sftpUsername =
    mode === 'member' && panelData?.username
      ? `${panelData.username}.${details.identifier}`
      : null;
  const sftpUri = buildSftpUri(sftpHost, sftpPort, sftpUsername);

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      showSuccess(t('errors.copied'));
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1500);
    } catch {
      showError(t('errors.copyFailed'));
    }
  };

  const renderCopyBtn = (key: string, value: string, disabled = false) => (
    <RowActionButton
      disabled={disabled}
      title={t('common.copy')}
      onClick={() => void copyValue(key, value)}
    >
      {copiedKey === key ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
    </RowActionButton>
  );

  const handleConfirmReset = async () => {
    try {
      const nextPass = await resetPassword();
      setResetOpen(false);
      if (nextPass) {
        showSuccess(tPanel('passwordResetSuccess'));
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_PANEL_INVALID_PASSWORD');
    }
  };

  const footerContent = (
    <div className="flex w-full flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-fg-dim">
        {mode === 'admin' ? t('sftp.adminNotice') : t('console.sftpNote')}
      </p>
      <a href={sftpUri} className={DRAWER_PRIMARY_BTN}>
        <ExternalLink size={13} />
        {t('sftp.launch')}
      </a>
    </div>
  );

  return (
    <div className="w-full font-sans">
      <div className={`${DRAWER_HEADER_ROW} ${SFTP_GRID_COLS}`}>
        <span>{t('sftp.colCredential')}</span>
        <span>{t('sftp.colValue')}</span>
        <span className="text-end">{tCommon('action')}</span>
      </div>

      <div className={DRAWER_ROW_LIST}>
        <CompactSftpRow
          label={t('sftp.address')}
          value={sftpUri}
          valueTitle={sftpUri}
          action={renderCopyBtn('uri', sftpUri)}
        />
        <CompactSftpRow
          label={t('sftp.hostPort')}
          value={`${formatSftpHost(sftpHost)}:${sftpPort}`}
          action={renderCopyBtn('host', `${formatSftpHost(sftpHost)}:${sftpPort}`)}
        />
        {mode === 'member' && (
          <>
            <CompactSftpRow
              label={t('sftp.username')}
              value={sftpUsername || (loading ? '…' : '—')}
              action={renderCopyBtn('user', sftpUsername || '', !sftpUsername)}
            />
            <CompactSftpRow
              label={t('sftp.email')}
              value={panelData?.email || (loading ? '…' : '—')}
              action={renderCopyBtn('email', panelData?.email || '', !panelData?.email)}
            />
            <CompactSftpRow
              label={t('sftp.password')}
              value={password || '••••••••••••'}
              valueTitle={password ? t('sftp.passwordShownOnce') : undefined}
              action={
                password ? (
                  renderCopyBtn('password', password)
                ) : (
                  <RowActionButton
                    disabled={resetting}
                    title={t('sftp.reset')}
                    onClick={() => setResetOpen(true)}
                    className="text-[#FF5722] hover:bg-[#FF5722]/10 hover:text-[#FF5722]"
                  >
                    <RefreshCw size={13} className={resetting ? 'animate-spin' : ''} />
                  </RowActionButton>
                )
              }
            />
          </>
        )}
      </div>

      {mode === 'member' && error && (
        <p className="mt-3 px-2 text-xs text-red-600 dark:text-red-400">{tBackendErrors.has(error) ? tBackendErrors(error) : error}</p>
      )}

      {mode === 'member' && (
        <ResetPasswordDrawer
          isOpen={resetOpen}
          onClose={() => setResetOpen(false)}
          onConfirm={handleConfirmReset}
          isLoading={resetting}
          username={panelData?.username}
          email={panelData?.email}
        />
      )}

      {footerTarget ? createPortal(footerContent, footerTarget) : null}
    </div>
  );
}
