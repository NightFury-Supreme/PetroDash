"use client";

import { useEffect, Suspense } from "react";
import { useIsClient } from "@/hooks/useIsClient";
import { useTranslations } from "next-intl";
import { useSearchParams } from "@/i18n/routing";
import { DashboardSkeleton } from "@/components/Skeleton";
import { DashboardContent, DashboardProvider, useDashboard } from "@/components/dashboard";
import { useBillingConfig, useCachedBillingMode } from "@/hooks/billing";
import { ContentAd } from "@/components/ads";
import { useToast } from "@/components/ui/ToastProvider";
import { ErrorState, DashboardButton, ErrorDescription } from "@/components/ui/ErrorState";
import { RefreshCw, LayoutDashboard } from "lucide-react";

function DashboardContentWrapper() {
  const mounted = useIsClient();
  const { loading, error } = useDashboard();
  const { config: billingConfig, loaded: billingLoaded, error: billingError } = useBillingConfig();
  const cachedBillingMode = useCachedBillingMode();
  const effectiveMode = billingLoaded ? billingConfig.mode : cachedBillingMode;
  const searchParams = useSearchParams();
  const { showError, showSuccess } = useToast();
  const t = useTranslations('Dashboard');
  const tCommon = useTranslations('Common');

  useEffect(() => {
    const verified = searchParams.get('verified');
    if (verified === '1') {
      try {
        sessionStorage.removeItem('verify_email');
      } catch (storageErr) {
        console.warn('Failed to clear verify_email from sessionStorage:', storageErr);
      }
      window.dispatchEvent(new Event('user:refresh'));
      const url = new URL(window.location.href);
      url.searchParams.delete('verified');
      window.history.replaceState({}, '', url.toString());
      showSuccess(t('emailVerifiedSuccess'));
    }
  }, [searchParams, showSuccess, t]);

  useEffect(() => {
    if (error) {
      showError(error);
    }
  }, [error, showError]);

  if (!mounted || loading || (!billingLoaded && !billingError)) {
    return (
      <div className="p-4 sm:p-6 bg-background min-h-screen">
        <DashboardSkeleton mode={effectiveMode} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col bg-background min-h-screen">
        <ErrorState
          icon={<LayoutDashboard strokeWidth={1.5} className="w-[64px] h-[64px] sm:w-[80px] sm:h-[80px]" />}
          kicker={tCommon('errors.loadError')}
          title={t('failedToLoadDashboard')}
          errorString={error}
          description={<ErrorDescription error={error} topic="Dashboard" />}
          buttons={
            <>
              <button
                onClick={() => window.location.reload()}
                className="flex items-center gap-2 bg-[#FF5722] text-white hover:bg-[#ff6939] px-4 py-2 rounded-md text-[13px] font-medium transition-colors"
              >
                <RefreshCw className="w-[14px] h-[14px]" />
                {tCommon('retry')}
              </button>
              <DashboardButton variant="secondary" />
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen">
      <DashboardContent />
      <ContentAd />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={
      <div className="p-4 sm:p-6 bg-background min-h-screen">
        <DashboardSkeleton mode={null} />
      </div>
    }>
      <DashboardProvider>
        <DashboardContentWrapper />
      </DashboardProvider>
    </Suspense>
  );
}
