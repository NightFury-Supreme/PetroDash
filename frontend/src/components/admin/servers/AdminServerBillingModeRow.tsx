'use client';

import React, { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Loader2, Coins, ArrowLeftRight } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { useToast } from '@/components/ui/ToastProvider';
import { formatCoins, type BillingMode, type ServerBillingInfo } from '@/utils/billing';

interface AdminServerBillingModeRowProps {
  serverId: string;
  billing?: ServerBillingInfo;
  disabled?: boolean;
  onChanged: () => void;
}

export function AdminServerBillingModeRow({
  serverId,
  billing,
  disabled = false,
  onChanged,
}: AdminServerBillingModeRowProps) {
  const t = useTranslations('admin.servers');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const locale = useLocale();
  const { showSuccess, showError } = useToast();
  const [updating, setUpdating] = useState(false);
  const [pendingMode, setPendingMode] = useState<BillingMode | null>(null);

  const currentMode: BillingMode = billing?.mode === 'hourly' ? 'hourly' : 'classic';

  const switchMode = async (nextMode: BillingMode) => {
    if (nextMode === currentMode || updating || disabled) return;
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return;
    setUpdating(true);
    try {
      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/billing/servers/${encodeURIComponent(serverId)}/mode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ mode: nextMode }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(extractApiErrorCode(d, 'ERR_INTERNAL_SERVER'));
      }
      setPendingMode(null);
      showSuccess(t('billingModeUpdated'));
      onChanged();
    } catch (err) {
      const code = err instanceof Error ? err.message : 'ERR_INTERNAL_SERVER';
      showError(tErrorBackend.has(code) ? tErrorBackend(code) : code);
    } finally {
      setUpdating(false);
    }
  };

  const modeLabel = (mode: BillingMode) =>
    mode === 'classic' ? t('billingClassicShort') : t('billingHourlyShort');

  return (
    <>
      <section className="mt-8 flex flex-col gap-3 border-t border-foreground/[0.06] pt-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Coins size={14} className="text-fg-dim" />
            <h2 className="text-sm font-semibold text-foreground">{t('billingModeTitle')}</h2>
          </div>
          <p className="mt-1 text-xs text-fg-dim">
            {currentMode === 'hourly'
              ? t('billingModeHourlyInfo', { rate: formatCoins(billing?.hourlyRate || 0, locale) })
              : t('billingModeClassicInfo')}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {(['classic', 'hourly'] as BillingMode[]).map((mode) => {
            const active = currentMode === mode;
            return (
              <button
                key={mode}
                type="button"
                disabled={disabled || updating || active}
                onClick={() => setPendingMode(mode)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed ${
                  active
                    ? 'border-foreground/20 bg-foreground/10 text-foreground'
                    : 'border-line bg-surface-5 text-fg-dim hover:bg-surface-hover hover:text-foreground disabled:opacity-40'
                }`}
              >
                {updating && pendingMode === mode && <Loader2 size={12} className="animate-spin" />}
                {modeLabel(mode)}
              </button>
            );
          })}
        </div>
      </section>

      <Drawer
        isOpen={Boolean(pendingMode)}
        onClose={() => { if (!updating) setPendingMode(null); }}
        title={t('billingModeTitle')}
        subtitle={pendingMode ? `${modeLabel(currentMode)} → ${modeLabel(pendingMode)}` : undefined}
        icon={<ArrowLeftRight size={20} className="text-fg-secondary" />}
        footer={
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={updating}
              onClick={() => setPendingMode(null)}
              className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-line px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-fg-dim transition-colors hover:bg-surface-4 hover:text-foreground disabled:opacity-50"
            >
              {tCommon('cancel')}
            </button>
            <button
              type="button"
              disabled={updating || !pendingMode}
              onClick={() => { if (pendingMode) void switchMode(pendingMode); }}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors hover:bg-[#E64D1F] disabled:opacity-50"
            >
              {updating ? <Loader2 size={14} className="animate-spin shrink-0" /> : tCommon('confirm')}
            </button>
          </div>
        }
      >
        {pendingMode && (
          <div className="space-y-4 text-sm text-fg-secondary">
            <p>
              {pendingMode === 'hourly'
                ? t('billingModeHourlyInfo', { rate: formatCoins(billing?.hourlyRate || 0, locale) })
                : t('billingModeClassicInfo')}
            </p>
          </div>
        )}
      </Drawer>
    </>
  );
}
