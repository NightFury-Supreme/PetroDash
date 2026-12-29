"use client";

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/routing';
import { XCircle, ArrowLeft } from 'lucide-react';
import { ErrorState, DashboardButton } from '@/components/ui/ErrorState';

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
      description={<p className="m-0">{t('paymentCancelledDesc')}</p>}
      buttons={
        <>
          <button
            type="button"
            onClick={() => router.push('/shop')}
            className="flex items-center gap-2 bg-[#FF5722] text-white hover:bg-[#ff6939] px-4 py-2 rounded-md text-[13px] font-medium transition-colors"
          >
            <ArrowLeft className="w-[14px] h-[14px]" />
            {t('returnToShop')}
          </button>
          <DashboardButton variant="secondary" label={t('goToDashboard')} />
        </>
      }
    />
  );
}
