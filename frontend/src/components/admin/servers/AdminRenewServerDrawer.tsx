'use client';

import { useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { RefreshCw, Loader2, ArrowRight, Minus, Plus } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { useToast } from '@/components/ui/ToastProvider';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import type { ServerRenewalInfo } from '@/utils/billing';

interface AdminRenewServerDrawerProps {
  isOpen: boolean;
  serverId: string;
  serverName: string;
  renewal: ServerRenewalInfo;
  isSuspendedForRenewal?: boolean;
  onClose: () => void;
  onRenewed: () => void;
}

export function AdminRenewServerDrawer({
  isOpen,
  serverId,
  serverName,
  renewal,
  isSuspendedForRenewal = false,
  onClose,
  onRenewed,
}: AdminRenewServerDrawerProps) {
  const t = useTranslations('admin.servers');
  const tDash = useTranslations('Dashboard');
  const tCommon = useTranslations('Common');
  const tBackend = useTranslations('BackendErrors');
  const format = useFormatter();
  const { showError, showSuccess } = useToast();

  const [submitting, setSubmitting] = useState(false);
  const [hours, setHours] = useState<number>(() => Math.max(1, renewal.intervalHours || 24));
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    if (!isOpen) return;
    const frame = requestAnimationFrame(() => {
      setNowMs(Date.now());
      setHours(Math.max(1, renewal.intervalHours || 24));
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen, serverId, renewal.intervalHours]);

  const safeInterval = Math.max(1, renewal.intervalHours || 24);
  const safeHours = Math.max(1, Math.min(8760, Math.floor(hours) || safeInterval));
  const currentExpMs = renewal.expiresAt ? new Date(renewal.expiresAt).getTime() : 0;
  const effectiveNowMs = nowMs > 0 ? nowMs : currentExpMs;
  const baseMs = Number.isFinite(currentExpMs) && currentExpMs > effectiveNowMs ? currentExpMs : effectiveNowMs;
  const nextExpiry = effectiveNowMs > 0 ? new Date(baseMs + safeHours * 3600000) : null;

  const formatDateTime = (date: Date | null) => {
    if (!date || Number.isNaN(date.getTime())) return '—';
    return format.dateTime(date, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const handleConfirm = async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return;
    setSubmitting(true);
    try {
      const res = await fetchWithRetry(
        createApiUrl(`/api/admin/servers/${encodeURIComponent(serverId)}/renew`).toString(),
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ hours: safeHours }),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const code = extractApiErrorCode(data, '');
        throw new Error(code && tBackend.has(code) ? tBackend(code) : (code || tDash('renewal.failed')));
      }
      showSuccess(
        data?.unsuspended
          ? t('success.serverRenewedUnsuspended', { name: serverName, hours: safeHours })
          : t('success.serverRenewed', { name: serverName, hours: safeHours })
      );
      onRenewed();
      onClose();
    } catch (err) {
      showError(err instanceof Error ? err.message : tDash('renewal.failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const presets = [24, 72, 168, 720];

  return (
    <Drawer
      isOpen={isOpen}
      onClose={() => { if (!submitting) onClose(); }}
      title={t('renewal.drawerTitle')}
      subtitle={serverName}
      icon={<RefreshCw className="text-fg-secondary" size={20} />}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-line px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-fg-dim hover:bg-surface-4 hover:text-foreground disabled:opacity-50"
          >
            {tCommon('cancel')}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConfirm()}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors hover:bg-[#E64D1F] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {submitting ? (
              <>
                <Loader2 size={14} className="animate-spin shrink-0" />
                {t('renewal.extend')}
              </>
            ) : (
              <>
                {t('renewal.extend')}
                <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 rtl:rotate-180 shrink-0" />
              </>
            )}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-6 font-sans">
        <div className="space-y-3 border-b border-foreground/[0.06] pb-4 text-[13px]">
          <div className="flex items-center justify-between">
            <span className="text-fg-subtle">{tDash('renewal.currentExpiry')}</span>
            <span className="font-medium text-fg-secondary tabular-nums">
              {renewal.expiresAt ? formatDateTime(new Date(renewal.expiresAt)) : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-fg-subtle">{tDash('renewal.newExpiry')}</span>
            <span className="font-semibold text-foreground tabular-nums">{formatDateTime(nextExpiry)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-fg-subtle">{tDash('renewal.duration')}</span>
            <span className="font-semibold text-foreground tabular-nums">+{safeHours}h</span>
          </div>
        </div>

        <div>
          <label htmlFor="admin-renew-hours" className="mb-2 block text-xs font-medium text-fg-dim">
            {t('renewal.hoursLabel')}
          </label>
          <div className="flex h-11 overflow-hidden rounded-lg border border-line-subtle bg-surface-4">
            <button
              type="button"
              disabled={submitting || safeHours <= 1}
              onClick={() => setHours((h) => Math.max(1, h - safeInterval))}
              className="flex w-11 items-center justify-center border-e border-line-subtle text-fg-subtle transition-colors hover:bg-surface-card hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
            >
              <Minus size={14} />
            </button>
            <input
              id="admin-renew-hours"
              type="number"
              min={1}
              max={8760}
              step={1}
              disabled={submitting}
              value={safeHours}
              onChange={(e) => {
                const val = Math.floor(Number(e.target.value));
                setHours(Number.isFinite(val) ? Math.max(1, Math.min(8760, val)) : safeInterval);
              }}
              className="min-w-0 flex-1 bg-transparent px-4 text-center text-[13px] font-medium text-foreground outline-none tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <button
              type="button"
              disabled={submitting || safeHours >= 8760}
              onClick={() => setHours((h) => Math.min(8760, h + safeInterval))}
              className="flex w-11 items-center justify-center border-s border-line-subtle text-fg-subtle transition-colors hover:bg-surface-card hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
            >
              <Plus size={14} />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {presets.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={submitting}
                onClick={() => setHours(preset)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors tabular-nums ${
                  safeHours === preset
                    ? 'border-[#FF5722]/60 text-[#FF5722]'
                    : 'border-foreground/[0.08] text-fg-dim hover:text-foreground hover:border-foreground/20'
                }`}
              >
                +{preset >= 24 && preset % 24 === 0 ? `${preset / 24}d` : `${preset}h`}
              </button>
            ))}
          </div>
        </div>

        {isSuspendedForRenewal && (
          <p className="border-s-2 border-foreground/20 ps-3 py-0.5 text-xs text-fg-dim leading-relaxed">
            {tDash('renewal.unsuspendNote')}
          </p>
        )}
      </div>
    </Drawer>
  );
}
