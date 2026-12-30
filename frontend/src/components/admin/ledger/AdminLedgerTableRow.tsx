'use client';

import React from 'react';
import { Package, Download, RotateCcw, Ban, Loader2 } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { StatusIndicator, UserAvatar, RowActionButton } from '@/components/ui';
import { PayPalIcon, RazorpayIcon } from '@/components/admin/settings/Shared';
import type { LedgerItem } from '@/hooks/admin/ledger';
import { formatCoins } from '@/utils/billing';

interface AdminLedgerTableRowProps {
  item: LedgerItem;
  onRefund: (id: string) => void;
  onVoid: (id: string) => void;
  onDownloadInvoice: (id: string) => void;
  refunding: string | null;
  voiding: string | null;
  downloading: string | null;
}

export function AdminLedgerTableRow({
  item,
  onRefund,
  onVoid,
  onDownloadInvoice,
  refunding,
  voiding,
  downloading,
}: AdminLedgerTableRowProps) {
  const t = useTranslations('Admin.ledger');
  const tCommon = useTranslations('Common');
  const format = useFormatter();
  const locale = useLocale();

  const normStatus = String(item.status || '').toLowerCase();
  let currentStatus = 'unknown';
  let statusLabel = normStatus.toUpperCase();

  if (normStatus === 'completed' || normStatus === 'paid') {
    currentStatus = 'success';
    statusLabel = t('completed');
  } else if (normStatus === 'failed') {
    currentStatus = 'error';
    statusLabel = t('failed');
  } else if (normStatus === 'refunded') {
    currentStatus = 'warning';
    statusLabel = t('refunded');
  } else if (normStatus === 'voided') {
    currentStatus = 'neutral';
    statusLabel = t('voided');
  } else if (normStatus === 'created' || normStatus === 'pending') {
    currentStatus = 'pending';
    statusLabel = t('created');
  }

  const userAvatar =
    item.userId?.profilePicture ||
    item.userId?.oauthProviders?.discord?.avatar ||
    item.userId?.oauthProviders?.google?.picture;

  const planName =
    item.itemType === 'credit_topup'
      ? t('creditTopUpLabel', { coins: formatCoins(Number(item.meta?.creditsToCredit || 0), locale) })
      : (typeof item.planId === 'object' && item.planId ? item.planId.name : null) ||
        (typeof item.planId === 'string' ? item.planId : null) ||
        tCommon('unknown');

  const isRefundableProvider = item.provider === 'paypal' || item.provider === 'razorpay';
  const canRefund = item.status === 'COMPLETED' && isRefundableProvider;
  const canVoid = item.status === 'CREATED' && isRefundableProvider;
  const canInvoice = item.status === 'COMPLETED';
  const hasActions = canInvoice || canRefund || canVoid;

  const cols = 'lg:grid-cols-[1.3fr_1.5fr_1.2fr_105px_125px_110px_90px]';
  const currCode = (item.currency || 'USD').toUpperCase();
  const decimals = ['JPY', 'KRW', 'HUF', 'TWD', 'VND'].includes(currCode)
    ? 0
    : ['BHD', 'IQD', 'JOD', 'KWD', 'OMR', 'TND'].includes(currCode)
      ? 3
      : 2;

  const formattedAmount = format.number(Number(item.amount || 0), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <div className={`group flex flex-col gap-3 px-4 py-4 sm:px-5 transition hover:bg-foreground/[0.015] lg:grid lg:gap-4 ${cols} lg:items-center`}>
      <div className="flex items-start justify-between gap-3 lg:contents">
        <div className="min-w-0">
          <span className="block truncate font-mono text-xs sm:text-sm text-fg-body font-medium" title={item.id}>
            {item.id}
          </span>
          <span className="block truncate text-[11px] lg:text-[10px] text-fg-subtle mt-0.5 tabular-nums">
            {format.dateTime(new Date(item.createdAt), {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        </div>

        <div className="shrink-0 pt-0.5 lg:hidden">
          <StatusIndicator status={currentStatus} label={statusLabel} size="sm" />
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 lg:contents">
        <div className="min-w-0">
          {item.userId?.id ? (
            <Link
              href={`/admin/users/${item.userId.id}`}
              className="flex items-center gap-2 group/link w-fit max-w-full"
            >
              <UserAvatar
                src={userAvatar}
                username={item.userId.username}
                email={item.userId.email}
                size="sm"
                rounded="full"
              />
              <div className="min-w-0">
                <p className="text-xs font-medium text-fg-secondary group-hover/link:text-[#FF5722] transition-colors truncate">
                  {item.userId.username}
                </p>
                <p className="hidden lg:block text-[10px] text-fg-faint truncate">
                  {item.userId.email}
                </p>
              </div>
            </Link>
          ) : (
            <span className="text-xs text-fg-dim">{tCommon('deletedUser')}</span>
          )}
        </div>

        <div className="min-w-0 shrink-0 text-end lg:hidden">
          <div className="flex items-baseline justify-end gap-1 text-sm tabular-nums">
            <span className="font-semibold text-foreground/90">{formattedAmount}</span>
            <span className="text-[10px] text-fg-dim">{item.currency || 'USD'}</span>
          </div>
          {item.baseCurrency && item.baseCurrency !== item.currency && item.baseAmount != null && (
            <span className="block text-[10px] text-fg-faint tabular-nums">
              {t('fxSnapshot', {
                amount: format.number(Number(item.baseAmount), { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                currency: item.baseCurrency,
                rate: item.exchangeRate ? format.number(Number(item.exchangeRate), { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '1',
              })}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-fg-muted lg:contents">
        <div className="flex min-w-0 items-center gap-1.5 lg:gap-2 lg:text-sm">
          <Package size={13} className="text-fg-faint shrink-0" />
          <span className="truncate">{planName}</span>
        </div>

        <span className="text-fg-ghost lg:hidden" aria-hidden="true">·</span>

        <div className="flex shrink-0 items-center gap-1.5 text-xs text-fg-muted">
          {item.provider === 'razorpay' ? <RazorpayIcon size={12} /> : item.provider === 'paypal' ? <PayPalIcon size={12} /> : null}
          <span className="capitalize">{item.provider || t('system')}</span>
        </div>
      </div>

      <div className="hidden lg:block min-w-0">
        <div className="flex flex-col">
          <div className="flex items-center gap-1 font-normal text-fg-body text-sm tabular-nums">
            <span className="font-semibold text-foreground/90">{formattedAmount}</span>
            <span className="text-[10px] text-fg-dim">{item.currency || 'USD'}</span>
          </div>
          {item.baseCurrency && item.baseCurrency !== item.currency && item.baseAmount != null && (
            <span className="text-[10px] text-fg-faint tabular-nums">
              {t('fxSnapshot', {
                amount: format.number(Number(item.baseAmount), { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                currency: item.baseCurrency,
                rate: item.exchangeRate ? format.number(Number(item.exchangeRate), { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '1',
              })}
            </span>
          )}
        </div>
      </div>

      <div className="hidden lg:block min-w-0">
        <StatusIndicator status={currentStatus} label={statusLabel} />
      </div>

      <div className={`${hasActions ? 'flex' : 'hidden lg:flex'} items-center justify-end gap-1.5`}>
        {canInvoice && (
          <RowActionButton
            variant="default"
            onClick={() => onDownloadInvoice(item.id)}
            disabled={downloading === item.id}
            title={t('downloadInvoice')}
          >
            {downloading === item.id ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
          </RowActionButton>
        )}
        {canRefund && (
          <RowActionButton
            variant="default"
            onClick={() => onRefund(item.id)}
            disabled={refunding === item.id}
            title={t('refundPayment')}
            className="text-yellow-500/80 hover:text-yellow-500 hover:bg-yellow-500/10"
          >
            {refunding === item.id ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />}
          </RowActionButton>
        )}
        {canVoid && (
          <RowActionButton
            variant="danger"
            onClick={() => onVoid(item.id)}
            disabled={voiding === item.id}
            title={t('voidCheckout')}
          >
            {voiding === item.id ? <Loader2 size={15} className="animate-spin" /> : <Ban size={15} />}
          </RowActionButton>
        )}
        {!hasActions && <span className="hidden lg:inline text-fg-faint text-xs">-</span>}
      </div>
    </div>
  );
}
