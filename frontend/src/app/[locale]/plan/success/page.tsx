"use client";

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '@/i18n/routing';
import { CheckCircle2, AlertCircle, ArrowLeft, Download, Loader2 } from 'lucide-react';
import { ErrorState, DashboardButton } from '@/components/ui/ErrorState';
import { useToast } from '@/components/ui/ToastProvider';
import { downloadInvoicePdf } from '@/utils/invoiceDownload';
import { usePayPalCapture } from '@/hooks/shop';
import { PaymentVerifyingState } from '@/components/shop/PaymentVerifyingState';
import { LegalLinksInline } from '@/components/legal';

export default function PlanSuccessPage() {
  const t = useTranslations('Shop');
  const tBackend = useTranslations('BackendErrors');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showError } = useToast();
  const { loading, success, isFreeOrder, paymentId, errorMessage } = usePayPalCapture();
  const [downloading, setDownloading] = useState(false);

  const rawOrderRef = searchParams.get('orderId') || searchParams.get('token') || '';
  const orderRef = /^[A-Za-z0-9_-]{1,64}$/.test(rawOrderRef) ? rawOrderRef : '';

  const handleDownloadInvoice = async () => {
    if (!paymentId || downloading) return;
    setDownloading(true);
    try {
      await downloadInvoicePdf(paymentId, false);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      showError(tBackend.has(code) ? tBackend(code) : t('invoiceFailed'));
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return <PaymentVerifyingState mode={isFreeOrder ? 'free' : 'payment'} />;
  }

  if (success) {
    return (
      <ErrorState
        fullScreen
        icon={
          <span className="text-emerald-500">
            <CheckCircle2 className="w-[64px] h-[64px] sm:w-[80px] sm:h-[80px]" strokeWidth={1.5} />
          </span>
        }
        title={isFreeOrder ? t('allSet') : t('paymentCompleted')}
        description={
          <div className="space-y-2">
            <p className="m-0">{isFreeOrder ? t('allSetDesc') : t('paymentCompletedDesc')}</p>
            {orderRef && (
              <p className="m-0 break-all font-mono text-[11px] text-fg-faint tabular-nums">{orderRef}</p>
            )}
            <LegalLinksInline className="pt-1" />
          </div>
        }
        buttons={
          <div className="flex flex-wrap items-center justify-center gap-3">
            <DashboardButton variant="primary" label={t('goToDashboard')} />
            {paymentId && (
              <button
                type="button"
                disabled={downloading}
                onClick={() => void handleDownloadInvoice()}
                className="flex shrink-0 whitespace-nowrap items-center gap-2 bg-surface-5 border border-line text-fg-dim hover:text-foreground px-4 py-2 rounded-md text-[13px] font-medium transition-colors disabled:opacity-50"
              >
                {downloading ? <Loader2 className="w-[14px] h-[14px] animate-spin" /> : <Download className="w-[14px] h-[14px]" />}
                {t('downloadInvoice')}
              </button>
            )}
          </div>
        }
      />
    );
  }

  return (
    <ErrorState
      fullScreen
      icon={
        <span className="text-red-500">
          <AlertCircle className="w-[64px] h-[64px] sm:w-[80px] sm:h-[80px]" strokeWidth={1.5} />
        </span>
      }
      title={t('paymentFailed')}
      description={
        <div className="space-y-2">
          <p className="m-0">{errorMessage || t('paymentFailedDesc')}</p>
          {orderRef && (
            <p className="m-0 font-mono text-[11px] text-fg-faint tabular-nums">{orderRef}</p>
          )}
          <LegalLinksInline className="pt-1" />
        </div>
      }
      buttons={
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => router.push('/shop')}
            className="flex shrink-0 whitespace-nowrap items-center gap-2 bg-[#FF5722] text-white hover:bg-[#ff6939] px-4 py-2 rounded-md text-[13px] font-medium transition-colors"
          >
            <ArrowLeft className="w-[14px] h-[14px] rtl:rotate-180" />
            {t('storeTitle')}
          </button>
          <DashboardButton variant="secondary" label={t('goToDashboard')} />
        </div>
      }
    />
  );
}
