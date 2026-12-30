'use client';

import { useState, useEffect } from 'react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { RefreshCw, Coins, Loader2, AlertTriangle, ArrowRight, Minus, Plus } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { LegalAgreementNotice } from '@/components/legal';
import { useToast } from '@/components/ui/ToastProvider';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { formatCoins, roundCoins, type ServerRenewalInfo } from '@/utils/billing';

interface RenewServerDrawerProps {
  isOpen: boolean;
  serverId: string;
  serverName: string;
  renewal: ServerRenewalInfo;
  userCoins?: number;
  isSuspendedForRenewal?: boolean;
  onClose: () => void;
  onRenewed: () => void;
}

export function RenewServerDrawer({
  isOpen,
  serverId,
  serverName,
  renewal,
  userCoins,
  isSuspendedForRenewal = false,
  onClose,
  onRenewed,
}: RenewServerDrawerProps) {
  const t = useTranslations('Dashboard');
  const tCommon = useTranslations('Common');
  const tBackend = useTranslations('BackendErrors');
  const format = useFormatter();
  const locale = useLocale();
  const { showError, showSuccess } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [periods, setPeriods] = useState(1);
  const [nowMs, setNowMs] = useState<number>(0);
  const [prevOpen, setPrevOpen] = useState(isOpen);

  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen);
    if (!isOpen) setPeriods(1);
  }

  useEffect(() => {
    if (!isOpen) return;
    const frame = requestAnimationFrame(() => setNowMs(Date.now()));
    return () => cancelAnimationFrame(frame);
  }, [isOpen, serverId]);

  const safeInterval = Math.max(1, renewal.intervalHours);
  const isFree = renewal.costCoins <= 0;
  const maxPeriods = Math.max(1, Math.min(720, Math.floor(8760 / safeInterval)));
  const safePeriods = isFree ? 1 : Math.max(1, Math.min(maxPeriods, Math.floor(periods) || 1));
  const totalHours = safeInterval * safePeriods;
  const totalCost = isFree ? 0 : roundCoins(renewal.costCoins * safePeriods);

  const currentExpMs = renewal.expiresAt ? new Date(renewal.expiresAt).getTime() : 0;
  const effectiveNowMs = nowMs > 0 ? nowMs : currentExpMs;
  const baseMs = Number.isFinite(currentExpMs) && currentExpMs > effectiveNowMs ? currentExpMs : effectiveNowMs;
  const nextExpiry = effectiveNowMs > 0 ? new Date(baseMs + totalHours * 3600000) : null;
  const insufficient = typeof userCoins === 'number' && totalCost > 0 && userCoins < totalCost;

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
        `${process.env.NEXT_PUBLIC_API_BASE || ''}/api/servers/${encodeURIComponent(serverId)}/renew`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ periods: safePeriods }),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const code = extractApiErrorCode(data, '');
        const msg = code && tBackend.has(code)
          ? tBackend(code)
          : (code || t('renewal.failed'));
        throw new Error(msg);
      }
      showSuccess(
        data?.unsuspended
          ? t('renewal.successUnsuspended', { name: serverName, hours: totalHours })
          : t('renewal.success', { name: serverName, hours: totalHours })
      );
      onRenewed();
      onClose();
    } catch (err) {
      showError(err instanceof Error ? err.message : t('renewal.failed'));
    } finally {
      setSubmitting(false);
    }
  };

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
            disabled={submitting || insufficient}
            onClick={() => void handleConfirm()}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors hover:bg-[#E64D1F] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {submitting ? (
              <>
                <Loader2 size={14} className="animate-spin shrink-0" />
                {t('renewal.confirm')}
              </>
            ) : (
              <>
                {t('renewal.confirm')}
                <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 rtl:rotate-180 shrink-0" />
              </>
            )}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-8 font-sans">
        <section className="border-b border-foreground/[0.07] pb-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center text-foreground/60">
                <RefreshCw className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-fg-body">
                  +{totalHours}h {serverName}
                </h2>
                <p className="mt-0.5 text-[11px] text-fg-dim">
                  {renewal.costCoins > 0
                    ? `${formatCoins(renewal.costCoins, locale)} ${t('billing.coins')} / ${safeInterval}h`
                    : `${t('billing.free')} / ${safeInterval}h`}
                </p>
              </div>
            </div>
            <div className="shrink-0 text-end">
              <p className="text-[9px] uppercase tracking-[0.1em] text-fg-faint">{t('renewal.cost')}</p>
              <p className="mt-0.5 text-xl font-semibold tracking-tight text-foreground tabular-nums">
                {totalCost > 0 ? formatCoins(totalCost, locale) : t('billing.free')}
                {totalCost > 0 && (
                  <span className="ms-1 text-[11px] font-normal text-fg-dim">{t('billing.coins')}</span>
                )}
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
              {t('renewal.drawerTitle')}
            </p>
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-fg-subtle">{t('renewal.duration')}</span>
                <span className="font-semibold text-foreground tabular-nums">+{totalHours}h</span>
              </div>
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-fg-subtle">{t('renewal.currentExpiry')}</span>
                <span className="font-medium text-fg-secondary tabular-nums">
                  {renewal.expiresAt ? formatDateTime(new Date(renewal.expiresAt)) : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-fg-subtle">{t('renewal.newExpiry')}</span>
                <span className="font-semibold text-foreground tabular-nums">{formatDateTime(nextExpiry)}</span>
              </div>
              {!isFree && typeof userCoins === 'number' && (
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-fg-subtle">{t('billing.yourBalance')}</span>
                  <span className={`inline-flex items-center gap-1.5 font-medium tabular-nums ${insufficient ? 'text-red-500 dark:text-red-400' : 'text-fg-secondary'}`}>
                    <Coins size={13} />
                    {formatCoins(userCoins, locale)} {t('billing.coins')}
                  </span>
                </div>
              )}
            </div>
          </div>

          {!isFree && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label htmlFor="renew-periods" className="text-xs font-medium text-fg-dim">
                  {t('renewal.periodsLabel')}
                </label>
                <span className="text-[10px] text-fg-dim tabular-nums">
                  {safePeriods} × {safeInterval}h = +{totalHours}h
                </span>
              </div>
              <div className="flex h-11 overflow-hidden rounded-lg border border-line-subtle bg-surface-4">
                <button
                  type="button"
                  aria-label={t('renewal.decrease')}
                  disabled={submitting || safePeriods <= 1}
                  onClick={() => setPeriods((p) => Math.max(1, p - 1))}
                  className="flex w-11 items-center justify-center border-e border-line-subtle text-fg-subtle transition-colors hover:bg-surface-card hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <Minus size={14} />
                </button>
                <input
                  id="renew-periods"
                  type="number"
                  min={1}
                  max={maxPeriods}
                  step={1}
                  disabled={submitting}
                  value={safePeriods}
                  onChange={(e) => {
                    const val = Math.floor(Number(e.target.value));
                    setPeriods(Number.isFinite(val) ? Math.max(1, Math.min(maxPeriods, val)) : 1);
                  }}
                  className="min-w-0 flex-1 bg-transparent px-4 text-center text-[13px] font-medium text-foreground outline-none tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  aria-label={t('renewal.increase')}
                  disabled={submitting || safePeriods >= maxPeriods}
                  onClick={() => setPeriods((p) => Math.min(maxPeriods, p + 1))}
                  className="flex w-11 items-center justify-center border-s border-line-subtle text-fg-subtle transition-colors hover:bg-surface-card hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
          )}

          <div className="rounded-lg border border-line-subtle bg-surface-4 p-4">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-[9px] uppercase tracking-[0.08em] text-fg-faint">{t('renewal.cost')}</p>
                <p className="mt-1 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                  {totalCost > 0 ? formatCoins(totalCost, locale) : t('billing.free')}
                </p>
              </div>
              {totalCost > 0 && (
                <span className="mb-1 text-[11px] text-fg-faint">{t('billing.coins')}</span>
              )}
            </div>
          </div>

          {isSuspendedForRenewal && (
            <p className="text-[11px] leading-relaxed text-fg-faint">{t('renewal.unsuspendNote')}</p>
          )}

          {insufficient && (
            <div className="flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
              <AlertTriangle size={13} className="shrink-0" />
              <span>{t('renewal.insufficient', { required: formatCoins(totalCost, locale), available: formatCoins(userCoins ?? 0, locale) })}</span>
            </div>
          )}
          <LegalAgreementNotice action="purchase" />
        </section>
      </div>
    </Drawer>
  );
}
