"use client";

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/routing';
import { XCircle, ArrowLeft } from 'lucide-react';
import { ErrorState, DashboardButton } from '@/components/ui/ErrorState';
import { LegalLinksInline } from '@/components/legal';

export default function PlanCancelPage() {
  const t = useTranslations('Shop');
  const router = useRouter();

  useEffect(() => {
    if (window.opener && !window.opener.closed) {
      window.close();
    }
  }, []);

  return (
    <ErrorState
      fullScreen
      icon={<XCircle className="w-[64px] h-[64px] sm:w-[80px] sm:h-[80px]" strokeWidth={1.5} />}
      title={t('paymentCancelled')}
      description={
        <div className="space-y-2">
          <p className="m-0">{t('paymentCancelledDesc')}</p>
          <LegalLinksInline className="pt-1" />
        </div>
      }
      buttons={
        <>
          <button
            type="button"
            onClick={() => router.push('/shop')}
            className="flex shrink-0 whitespace-nowrap items-center gap-2 bg-[#FF5722] text-white hover:bg-[#ff6939] px-4 py-2 rounded-md text-[13px] font-medium transition-colors"
          >
            <ArrowLeft className="w-[14px] h-[14px] rtl:rotate-180" />
            {t('returnToShop')}
          </button>
          <DashboardButton variant="secondary" label={t('goToDashboard')} />
        </>
      }
    />
  );
}
