import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Mail } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { Drawer } from '@/components/ui/Drawer';

export function EmailVerificationDrawer({
  isOpen,
  onClose,
  email,
  onVerify,
  onResend,
  rateLimit,
  onRateLimitChange,
  onChangeEmail,
}: {
  isOpen: boolean;
  onClose: () => void;
  email: string;
  onVerify: (code: string) => Promise<void>;
  onResend: () => Promise<void>;
  rateLimit: number;
  onRateLimitChange: (val: number) => void;
  onChangeEmail?: () => void;
}) {
  const t = useTranslations('Profile');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const [code, setCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const { showError, showSuccess } = useToast();

  const handleVerify = async () => {
    if (code.length !== 8) return;
    setIsLoading(true);
    try {
      await onVerify(code);
      showSuccess(t('emailVerifiedSuccess'));
      handleClose();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '';
      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('error')));
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    onClose();
    setCode('');
  };

  const resendLabel = (() => {
    if (resendLoading) return t('sending');
    if (rateLimit > 0) {
      const mins = Math.floor(rateLimit / 60);
      const secs = rateLimit % 60;
      return `${t('resendIn')} ${mins > 0 ? `${mins}m ` : ''}${secs}s`;
    }
    return t('resendCode');
  })();

  return (
    <Drawer isOpen={isOpen} onClose={handleClose} title={t('verifyEmailTitle')} subtitle={t('verifyEmailSubtitle')} icon={<Mail className="text-emerald-500" size={20} />}>
      <div className="grid gap-6 mt-2">
        <div className="flex items-center justify-between gap-2 bg-surface-4 border border-line rounded-lg p-3">
          <div className="min-w-0 text-[13px] text-start pe-2">
            <span className="text-fg-dim block text-[10px] uppercase tracking-wider mb-0.5">{t('emailAddress')}</span>
            <span className="block truncate font-medium text-foreground">{email || t('yourEmail')}</span>
          </div>
          {onChangeEmail && (
            <button type="button" onClick={onChangeEmail} className="shrink-0 px-3 py-1.5 bg-surface-card hover:bg-surface-highest border border-line-card rounded-md text-[11px] font-medium text-fg-muted hover:text-foreground transition-colors">
              {t('editEmail')}
            </button>
          )}
        </div>
        <p className="text-[13px] text-fg-dim leading-relaxed -mt-3">
          {t('codeSentDesc')}
        </p>

        <div>
          <label className="block text-[11px] uppercase tracking-wider text-fg-dim mb-2 font-medium">{t('verificationCode')}</label>
          <input 
            type="text" 
            dir="ltr"
            maxLength={8} 
            value={code} 
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} 
            disabled={isLoading}
            className="w-full h-11 rounded-lg border bg-surface-4 px-4 text-[14px] text-foreground outline-none focus:border-[#FF5722] transition-colors tracking-[0.2em] font-mono text-center disabled:opacity-50 border-line" 
            placeholder={t('placeholder12345678')} 
          />
          <div className="mt-2 flex items-center justify-end">
            <button 
              type="button" 
              onClick={async () => {
                if (resendLoading || rateLimit > 0) return;
                setResendLoading(true);
                try {
                  await onResend();
                  onRateLimitChange(60);
                  showSuccess(t('resendSuccess'));
                } catch (e: unknown) {
                  const retryAfter = (e as { retryAfter?: number })?.retryAfter;
                  if (typeof retryAfter === 'number') {
                    onRateLimitChange(retryAfter);
                  } else {
                    const msg = e instanceof Error ? e.message : '';
                    showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('error')));
                  }
                } finally {
                  setResendLoading(false);
                }
              }}
              disabled={resendLoading || rateLimit > 0}
              className="text-[11px] text-[#FF5722] hover:text-[#F4511E] transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium"
            >
              {resendLabel}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={handleVerify} disabled={isLoading || code.length !== 8} className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors disabled:cursor-not-allowed ${(isLoading || code.length !== 8) ? 'bg-surface-highest text-fg-dim' : 'bg-[#FF5722] hover:bg-[#F4511E] text-white'}`}>
            {isLoading ? <span className="h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" /> : t('verify')}
          </button>
        </div>
      </div>
    </Drawer>
  );
}
