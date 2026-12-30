import { downloadInvoicePdf } from "@/utils/invoiceDownload";
import React, { useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { Download, Loader2, Receipt } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { useTranslations, useFormatter } from "next-intl";
import { PaymentStatus } from "@/components/ui/PaymentStatus";
import { Pagination } from "@/components/Pagination";
import { AdminUserInvoicesSkeleton } from "@/components/skeletons/admin/user";

export interface UserInvoiceItem {
  id?: string;
  status: string;
  amount: number;
  currency?: string;
  createdAt: string;
  type?: string;
  description?: string;
  plan?: { name?: string };
  planId?: string | { name?: string };
  [key: string]: unknown;
}

interface InvoicesTabProps {
  invoices: UserInvoiceItem[];
  invoicePage: number;
  invoiceTotalPages: number;
  invoiceTotal: number;
  setInvoicePage: (page: number) => void;
  loading?: boolean;
}

export function InvoicesTab({
  invoices,
  invoicePage,
  invoiceTotalPages,
  invoiceTotal,
  setInvoicePage,
  loading = false,
}: InvoicesTabProps) {
  const { showError } = useToast();
  const t = useTranslations('Profile');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const tAdminUsers = useTranslations('admin.users');
  const format = useFormatter();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const downloadInvoice = async (id: string) => {
    try {
      setDownloadingId(id);
      await downloadInvoicePdf(id, true);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '';
      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('error')));
    } finally {
      setDownloadingId(null);
    }
  };

  const PAYMENTS_PER_PAGE = 10;

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-4 sm:mb-5 flex items-end justify-between">
          <div>
            <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('paymentHistory')}</h3>
            <p className="mt-1.5 text-sm text-fg-dim">{t('paymentHistoryDesc')}</p>
          </div>
        </div>

        <div className="hidden gap-4 grid-cols-[1.8fr_1fr_1.5fr_1fr_1fr_70px] border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/25 md:grid">
          <span>{t('paymentId')}</span>
          <span>{t('date')}</span>
          <span>{t('plan')}</span>
          <span>{t('amount')}</span>
          <span>{t('status')}</span>
          <span className="text-end">{t('invoice')}</span>
        </div>

        {loading ? (
          <AdminUserInvoicesSkeleton showHeader={false} showTableHead={false} />
        ) : (
          <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
            {!invoices || invoices.length === 0 ? (
              <EmptyState icon={Receipt} title={t('noPaymentsYet')} />
            ) : (
            invoices.map((inv, i: number) => {
              const paymentId = inv.id;
              const isPaid = inv.status === "COMPLETED" || inv.status === "PAID";
              const planName = inv.plan?.name || (typeof inv.planId === 'object' && inv.planId ? inv.planId.name : null) || (typeof inv.planId === 'string' ? inv.planId : null) || (inv.type === 'ADD_FUNDS' ? tAdminUsers('addedFunds') : (typeof inv.description === 'string' ? inv.description : null) || tAdminUsers('planPurchase'));
              const amountText = typeof inv.amount === 'number'
                ? format.number(inv.amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                : String(inv.amount);
              const dateText = format.dateTime(new Date(inv.createdAt), { dateStyle: 'medium' });

              return (
                <div
                  key={paymentId || i}
                  className="group flex flex-col gap-2.5 px-4 py-4 sm:px-5 transition hover:bg-foreground/[0.015] md:grid md:gap-4 md:py-5 md:grid-cols-[1.8fr_1fr_1.5fr_1fr_1fr_70px] md:items-center"
                >
                  <div className="flex items-start justify-between gap-3 md:contents">
                    <div className="min-w-0 md:order-1">
                      <p className="truncate text-sm font-medium text-foreground md:hidden">{planName}</p>
                      <span className="mt-0.5 block truncate font-mono text-[11px] md:mt-0 md:text-xs text-fg-dim" title={paymentId}>
                        {paymentId}
                      </span>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground md:hidden whitespace-nowrap">
                      {amountText}
                      <span className="ms-1 text-[10px] font-normal text-fg-dim">{inv.currency || 'USD'}</span>
                    </span>
                  </div>

                  <div className="hidden md:block md:order-2 min-w-0">
                    <span className="text-xs text-fg-dim tabular-nums">{dateText}</span>
                  </div>
                  <div className="hidden md:block md:order-3 min-w-0">
                    <span className="block truncate text-xs font-medium text-fg-secondary">{planName}</span>
                  </div>
                  <div className="hidden md:block md:order-4 min-w-0">
                    <span className="text-xs font-medium tabular-nums text-fg-secondary whitespace-nowrap">
                      {amountText}
                      <span className="ms-1 text-fg-faint">{inv.currency || 'USD'}</span>
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 md:contents">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 md:order-5">
                      <span className="text-xs text-fg-dim tabular-nums md:hidden">{dateText}</span>
                      <PaymentStatus status={inv.status} />
                    </div>
                    <div className="shrink-0 md:order-6 md:text-end">
                      {isPaid ? (
                        <button
                          type="button"
                          onClick={() => paymentId && downloadInvoice(paymentId)}
                          disabled={downloadingId === paymentId}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#FF5722] transition-colors hover:text-[#E64D1F] focus:outline-none focus:ring-2 focus:ring-[#FF5722]/30 disabled:opacity-50 disabled:cursor-wait"
                        >
                          {downloadingId === paymentId ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Download className="h-3 w-3" />
                          )}
                          PDF
                        </button>
                      ) : (
                        <span className="hidden md:inline text-xs text-fg-faint">—</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
        )}
        <Pagination
          currentPage={invoicePage}
          totalPages={invoiceTotalPages}
          totalItems={invoiceTotal}
          pageSize={PAYMENTS_PER_PAGE}
          onPageChange={setInvoicePage}
          loading={loading}
          itemName={t('payments')}
        />
      </section>
    </div>
  );
}

