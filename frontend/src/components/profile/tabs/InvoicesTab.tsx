'use client';

import { Download, Loader2, Receipt } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import React from 'react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { Pagination } from '@/components/Pagination';
import { PaymentStatus } from '@/components/ui/PaymentStatus';
import { useInvoices, PaymentItem } from '@/hooks/profile';
import { InvoicesSkeleton } from '@/components/skeletons/profile';
import { formatCoins } from '@/utils/billing';

export function InvoicesTab({ currency = "USD" }: { currency?: string }) {
  const t = useTranslations('Profile');

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-4 sm:mb-5 flex items-end justify-between">
          <div>
            <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('paymentHistory')}</h3>
            <p className="mt-1.5 text-sm text-fg-dim">{t('paymentHistoryDesc')}</p>
          </div>
        </div>
        <PaymentsSection currency={currency} />
      </section>
    </div>
  );
}

function PaymentsSection({ currency }: { currency: string }) {
  const t = useTranslations('Profile');
  const PAYMENTS_PER_PAGE = 10;
  const {
    payments,
    page,
    setPage,
    totalPages,
    totalPayments,
    loading,
    downloadingId,
    downloadInvoice,
  } = useInvoices(PAYMENTS_PER_PAGE);

  return (
    <div>
      <div className="hidden gap-4 grid-cols-[1.8fr_1fr_1.5fr_1fr_1fr_70px] border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-fg-faint md:grid">
        <span>{t('paymentId')}</span>
        <span>{t('date')}</span>
        <span>{t('plan')}</span>
        <span>{t('amount')}</span>
        <span>{t('status')}</span>
        <span className="text-end">{t('invoice')}</span>
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
        {loading ? (
          <InvoicesSkeleton showHeader={false} />
        ) : payments.length === 0 ? (
          <EmptyState icon={Receipt} title={t('noPaymentsYet')} />
        ) : (
          payments.map((payment, i) => (
            <PaymentRow
              key={payment.id || i}
              payment={payment}
              currency={currency}
              isDownloading={downloadingId === payment.id}
              onDownload={() => downloadInvoice(payment.id)}
            />
          ))
        )}
      </div>

      <Pagination
        currentPage={page}
        totalPages={totalPages}
        totalItems={totalPayments}
        pageSize={PAYMENTS_PER_PAGE}
        onPageChange={setPage}
        loading={loading}
        itemName={t('payments')}
      />
    </div>
  );
}

function PaymentRow({
  payment,
  currency,
  isDownloading,
  onDownload,
}: {
  payment: PaymentItem;
  currency: string;
  isDownloading: boolean;
  onDownload: () => void;
}) {
  const t = useTranslations('Profile');
  const format = useFormatter();
  const locale = useLocale();
  const isPaid = payment.status === "COMPLETED" || payment.status === "PAID";
  const planLabel = payment.itemType === 'credit_topup'
    ? t('creditTopUpLabel', { coins: formatCoins(Number(payment.creditsToCredit || 0), locale) })
    : (payment.plan?.name || payment.planId || '—');
  const amountLabel = typeof payment.amount === 'number'
    ? format.number(payment.amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : payment.amount;
  const formattedDate = format.dateTime(new Date(payment.createdAt), { year: 'numeric', month: 'short', day: 'numeric' });
  const currencyCode = payment.currency || currency;

  return (
    <div className="group flex flex-col gap-2.5 px-4 py-4 sm:px-5 transition hover:bg-foreground/[0.015] md:grid md:gap-4 md:py-5 md:grid-cols-[1.8fr_1fr_1.5fr_1fr_1fr_70px] md:items-center">
      <div className="flex items-start justify-between gap-3 md:contents">
        <div className="min-w-0 md:order-1">
          <p className="truncate text-sm font-medium text-foreground md:hidden">{planLabel}</p>
          <span className="mt-0.5 block truncate font-mono text-[11px] md:mt-0 md:text-xs text-fg-dim" title={payment.id}>
            {payment.id}
          </span>
        </div>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground md:hidden whitespace-nowrap">
          {amountLabel}
          <span className="ms-1 text-[10px] font-normal text-fg-dim">{currencyCode}</span>
        </span>
      </div>

      <div className="hidden md:block md:order-2 min-w-0">
        <span className="text-xs text-fg-dim tabular-nums">{formattedDate}</span>
      </div>
      <div className="hidden md:block md:order-3 min-w-0">
        <span className="block truncate text-xs font-medium text-fg-secondary">{planLabel}</span>
      </div>
      <div className="hidden md:block md:order-4 min-w-0">
        <span className="text-xs font-medium tabular-nums text-fg-secondary whitespace-nowrap">
          {amountLabel}
          <span className="ms-1 text-fg-faint">{currencyCode}</span>
        </span>
      </div>

      <div className="flex items-center justify-between gap-3 md:contents">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 md:order-5">
          <span className="text-xs text-fg-dim tabular-nums md:hidden">{formattedDate}</span>
          <PaymentStatus status={payment.status} />
        </div>
        <div className="shrink-0 md:order-6 md:text-end">
          {isPaid ? (
            <button
              type="button"
              onClick={onDownload}
              disabled={isDownloading}
              aria-label={t('invoice')}
              title={t('invoice')}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-fg-dim transition-colors duration-150 hover:text-[#FF5722] focus:outline-none focus:ring-2 focus:ring-[#FF5722]/30 disabled:opacity-50 disabled:cursor-wait"
            >
              {isDownloading ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            </button>
          ) : (
            <span className="hidden md:inline text-xs text-fg-faint">—</span>
          )}
        </div>
      </div>
    </div>
  );
}
