import { downloadInvoicePdf } from "@/utils/invoiceDownload";
import React, { useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { Download, Loader2, Receipt } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { useTranslations, useLocale } from "next-intl";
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
  const locale = useLocale();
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
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('paymentHistory')}</h3>
            <p className="mt-2 text-sm text-foreground/35">{t('paymentHistoryDesc')}</p>
          </div>
        </div>

        <div className="hidden gap-4 grid-cols-[1.8fr_1fr_1.5fr_1fr_1fr_70px] border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/20 md:grid">
          <span>{t('paymentId')}</span>
          <span>{t('date')}</span>
          <span>{t('plan')}</span>
          <span>{t('amount')}</span>
          <span>{t('status')}</span>
          <span className="text-right">{t('invoice')}</span>
        </div>

        {loading ? (
          <AdminUserInvoicesSkeleton showHeader={false} showTableHead={false} />
        ) : (
          <div className="divide-y divide-foreground/[0.06]">
            {!invoices || invoices.length === 0 ? (
              <EmptyState icon={Receipt} title={t('noPaymentsYet')} />
            ) : (
            invoices.map((inv, i: number) => {
              const paymentId = inv.id;
              const isPaid = inv.status === "COMPLETED" || inv.status === "PAID";
              const planName = inv.plan?.name || (typeof inv.planId === 'object' && inv.planId ? inv.planId.name : null) || (typeof inv.planId === 'string' ? inv.planId : null) || (inv.type === 'ADD_FUNDS' ? tAdminUsers('addedFunds') : (typeof inv.description === 'string' ? inv.description : null) || tAdminUsers('planPurchase'));

              return (
                <div
                  key={paymentId || i}
                  className="group grid grid-cols-1 gap-4 px-5 py-5 transition hover:bg-foreground/[0.015] md:grid-cols-[1.8fr_1fr_1.5fr_1fr_1fr_70px] md:items-center"
                >
                  <div className="min-w-0">
                    <p className="mb-1 text-[9px] uppercase tracking-wider text-foreground/15 md:hidden">{t('paymentId')}</p>
                    <span className="block truncate font-mono text-xs text-foreground/35" title={paymentId}>
                      {paymentId}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="mb-1 text-[9px] uppercase tracking-wider text-foreground/15 md:hidden">{t('date')}</p>
                    <span className="text-xs text-foreground/35">
                      {new Date(inv.createdAt).toLocaleDateString(locale)}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="mb-1 text-[9px] uppercase tracking-wider text-foreground/15 md:hidden">{t('plan')}</p>
                    <span className="truncate text-xs font-medium text-foreground/70">
                      {planName}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="mb-1 text-[9px] uppercase tracking-wider text-foreground/15 md:hidden">{t('amount')}</p>
                    <span className="text-xs font-medium text-foreground/70">
                      {typeof inv.amount === 'number' ? inv.amount.toFixed(2) : inv.amount}
                      <span className="ml-1 text-foreground/25">{inv.currency || 'USD'}</span>
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="mb-1 text-[9px] uppercase tracking-wider text-foreground/15 md:hidden">{t('status')}</p>
                    <PaymentStatus status={inv.status} />
                  </div>
                  <div className="min-w-0 md:text-right">
                    {isPaid ? (
                      <button
                        type="button"
                        onClick={() => paymentId && downloadInvoice(paymentId)}
                        disabled={downloadingId === paymentId}
                        className="inline-flex items-center gap-1 text-xs text-[#FF5722] transition-colors hover:text-[#E64D1F] focus:outline-none focus:ring-2 focus:ring-[#FF5722]/30 disabled:opacity-50 disabled:cursor-wait"
                      >
                        {downloadingId === paymentId ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Download className="h-3 w-3" />
                        )}
                        PDF
                      </button>
                    ) : (
                      <span className="text-xs text-foreground/25">—</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
        )}

        {/* PAGINATION */}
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

