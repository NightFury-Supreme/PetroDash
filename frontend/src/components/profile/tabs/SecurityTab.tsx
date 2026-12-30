import React from 'react';
import { useTranslations } from 'next-intl';
import { Mail, ShieldCheck, KeyRound, AlertCircle } from "lucide-react";
import { SecurityItem } from '../ui/SecurityItem';
import { SecuritySkeleton } from '@/components/skeletons/profile';

export interface SecurityProps {
  emailVerified: boolean;
  emailVerification: boolean;
  loginMethod?: string;
  hasPassword?: boolean;
  tfaEnabled: boolean;
  emailRateLimit?: number;
  tfaLoading?: boolean;
  loading?: boolean;
  onChangePassword: () => void;
  onSetup2FA: () => void;
  onDisable2FA: () => void;
  onVerifyEmail: () => void;
}

export function Security({
  emailVerified,
  emailVerification,
  loginMethod,
  hasPassword,
  tfaEnabled,
  emailRateLimit = 0,
  tfaLoading = false,
  loading = false,
  onChangePassword,
  onSetup2FA,
  onDisable2FA,
  onVerifyEmail,
}: SecurityProps) {
  const t = useTranslations('Profile');

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-4 sm:mb-5 flex items-end justify-between">
          <div>
            <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('security')}</h3>
            <p className="mt-1.5 text-sm text-fg-dim">{t('securityDesc')}</p>
          </div>
        </div>

        {loading ? (
          <SecuritySkeleton />
        ) : (
          <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
          {(hasPassword ?? loginMethod === 'email') && (
            <SecurityItem icon={<KeyRound size={14} />} title={t('password')} description={t('changePasswordDesc')} action={t('changePassword')} onAction={onChangePassword} />
          )}
          {emailVerification && (
            <SecurityItem 
              icon={<Mail size={14} />} 
              title={t('emailSecurity')} 
              description={emailVerified ? t('emailVerifiedDesc') : t('emailUnverifiedDesc')} 
              status={emailVerified ? <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" /> : <AlertCircle size={16} className="text-[#FF5722] shrink-0" />} 
              action={
                !emailVerified ? (
                  emailRateLimit > 0 ? (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <span className="text-[11px] text-red-600 dark:text-red-400 font-medium tabular-nums">
                        {t('tryAfter')} {Math.floor(emailRateLimit / 60) > 0 ? `${Math.floor(emailRateLimit / 60)}m ` : ''}{emailRateLimit % 60}s
                      </span>
                      <button type="button" disabled className="h-8 shrink-0 whitespace-nowrap rounded-md bg-surface-card px-3 text-[11px] font-medium text-fg-subtle opacity-50 cursor-not-allowed">{t('verifyEmail')}</button>
                    </div>
                  ) : (
                    t('verifyEmail')
                  )
                ) : undefined
              } 
              onAction={() => {
                if (!emailVerified && emailRateLimit === 0) {
                  onVerifyEmail();
                }
              }} 
            />
          )}
          <SecurityItem 
            icon={<ShieldCheck size={14} />} 
            title={t('tfa')} 
            description={tfaEnabled ? t('tfaEnabledDesc') : t('tfaDisabledDesc')} 
            action={
              <button
                type="button"
                role="switch"
                aria-checked={tfaEnabled}
                aria-label={t('tfa')}
                disabled={tfaLoading}
                onClick={tfaEnabled ? onDisable2FA : onSetup2FA}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-1 focus-visible:ring-foreground/30 ${
                  tfaLoading
                    ? 'cursor-wait justify-center bg-transparent'
                    : tfaEnabled
                    ? 'cursor-pointer bg-[#FF5722]'
                    : 'cursor-pointer bg-foreground/[0.15]'
                }`}
              >
                {tfaLoading ? (
                  <span
                    className="inline-block h-5 w-5 rounded-full border-2 border-foreground/20 border-t-foreground animate-spin"
                    style={{ animationDuration: '0.75s' }}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-200 ease-out ${tfaEnabled ? 'ltr:translate-x-6 rtl:-translate-x-6' : 'ltr:translate-x-1 rtl:-translate-x-1'}`}
                  />
                )}
              </button>
            } 
          />
        </div>
      )}
      </section>
    </div>
  );
}
