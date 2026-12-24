'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useAuthGuard } from '@/hooks/auth/useAuthGuard';
import { AuthSpinner } from './layout/AuthSpinner';
import { ErrorState, ErrorDescription } from '@/components/ui/ErrorState';

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isValidated, isPublic, authError, retryAuth } = useAuthGuard();
  const tCommon = useTranslations('Common');
  const tBackend = useTranslations('BackendErrors');

  if (isPublic || isValidated) {
    return <>{children}</>;
  }

  if (authError) {
    return (
      <div className="fixed inset-0 z-50 bg-background overflow-y-auto" role="alert">
        <ErrorState
          fullScreen
          showFooter={false}
          icon={<AlertTriangle strokeWidth={1.5} className="w-[56px] h-[56px]" />}
          kicker={tCommon('errors.loadError')}
          title={tCommon('errors.loadError')}
          errorString={authError}
          description={
            tBackend.has(authError) ? (
              <p>{tBackend(authError)}</p>
            ) : (
              <ErrorDescription error={authError} />
            )
          }
          buttons={
            <button
              type="button"
              onClick={retryAuth}
              className="flex items-center gap-2 bg-[#FF5722] text-white hover:bg-[#ff6939] px-4 py-2 rounded-md text-[13px] font-medium transition-colors"
            >
              <RefreshCw className="w-[14px] h-[14px]" />
              {tCommon('retry')}
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background"
      aria-label={tCommon('loading')}
      role="status"
    >
      <AuthSpinner />
    </div>
  );
}
