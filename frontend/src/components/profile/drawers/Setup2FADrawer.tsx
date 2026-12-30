import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { ShieldCheck, Check, ArrowRight, Copy } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { Drawer } from '@/components/ui/Drawer';
import { ValidationMsg } from '../ui/ValidationMsg';

export function Setup2FADrawer({
  isOpen,
  onClose,
  tfaSetupData,
  tfaBackupCodes,
  setTfaBackupCodes,
  verifyAndEnable2FA,
}: {
  isOpen: boolean;
  onClose: () => void;
  tfaSetupData: { secret: string; qrCodeUrl?: string; qr?: string } | null;
  tfaBackupCodes: string[] | null;
  setTfaBackupCodes: (codes: string[] | null) => void;
  verifyAndEnable2FA: (code: string) => Promise<void>;
}) {
  const t = useTranslations('Profile');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const [tfaVerifyCode, setTfaVerifyCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [touchedCode, setTouchedCode] = useState(false);
  const { showError, showSuccess } = useToast();
  const copyTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const codeValidation = useMemo(() => {
    if (!tfaVerifyCode) return { valid: false, message: t('codeRequired') };
    if (tfaVerifyCode.length !== 6) return { valid: false, message: t('code6Digits') };
    return { valid: true, message: t('code6DigitsEntered') };
  }, [tfaVerifyCode, t]);

  const handleClose = () => {
    onClose();
    setTfaBackupCodes(null);
    setTfaVerifyCode('');
    setTouchedCode(false);
  };

  const handleVerify = async () => {
    setTouchedCode(true);
    if (!codeValidation.valid) {
      showError(codeValidation.message);
      return;
    }
    setIsLoading(true);
    try {
      await verifyAndEnable2FA(tfaVerifyCode);
      showSuccess(t('tfaEnabledSuccess'));
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '';
      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('error')));
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyCodes = () => {
    if (!tfaBackupCodes) return;
    navigator.clipboard.writeText(tfaBackupCodes.join('\n'));
    setCopied(true);
    showSuccess(t('backupCodesCopied'));
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  const qrImageUrl = tfaSetupData?.qrCodeUrl || tfaSetupData?.qr;

  return (
    <Drawer isOpen={isOpen} onClose={handleClose} title={t('setup2faTitle')} subtitle={t('setup2faSubtitle')} icon={<ShieldCheck className="text-[#FF5722]" size={20} />}>
      <div className="grid gap-6 mt-2">
        {!tfaBackupCodes ? (
          <>
            {qrImageUrl && (
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 rounded-lg border border-line bg-surface-1 p-5">
                <div className="flex h-[130px] w-[130px] shrink-0 items-center justify-center rounded-lg border border-line bg-white p-2">
                  <img src={qrImageUrl} alt={tCommon('qrCodeAlt')} className="h-full w-full object-contain" />
                </div>
                <div className="min-w-0 w-full text-center sm:text-start">
                  <p className="text-[14px] font-semibold text-foreground">{t('scanQrCode')}</p>
                  <p className="mt-2 text-[12px] leading-relaxed text-fg-dim">
                    {t('scanQrCodeDesc')}
                  </p>
                  {tfaSetupData?.secret && (
                    <div className="mt-5 text-start">
                      <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-fg-dim">{t('cantScan')}</p>
                      <div className="flex items-center rounded-md border border-line-subtle bg-surface-3">
                        <code className="min-w-0 flex-1 truncate px-3 py-2 text-[12px] tracking-wider text-fg-muted">
                          {tfaSetupData.secret}
                        </code>
                        <button type="button" onClick={() => { 
                          navigator.clipboard.writeText(tfaSetupData.secret); 
                          setCopied(true);
                          showSuccess(t('secretCopied'));
                          if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
                          copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
                        }} className="flex h-9 w-10 shrink-0 items-center justify-center border-s border-line-subtle text-fg-subtle hover:bg-surface-5 hover:text-foreground transition">
                          {copied ? <Check size={14} className="text-[#FF5722]" /> : <Copy size={14} />}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="mt-6">
              <label htmlFor="two-factor-code" className="block text-[11px] uppercase tracking-wider text-fg-dim font-medium mb-2">
                {t('verificationCodeLabel')}
              </label>
              <div className="flex flex-wrap sm:flex-nowrap gap-2.5 sm:gap-3">
                <input
                  id="two-factor-code"
                  value={tfaVerifyCode}
                  onChange={(e) => { setTfaVerifyCode(e.target.value.replace(/\D/g, "").slice(0, 6)); setTouchedCode(true); }}
                  onKeyDown={(e) => { if (e.key === 'Enter' && codeValidation.valid && !isLoading) handleVerify(); }}
                  disabled={isLoading}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder={t('placeholder123456')}
                  className={`h-11 min-w-0 flex-1 rounded-lg border bg-surface-4 px-4 font-mono text-[16px] tracking-[0.2em] text-center text-foreground outline-none placeholder:text-fg-ghost focus:border-[#FF5722] disabled:opacity-50 transition-colors ${touchedCode && !codeValidation.valid ? 'border-red-400/30' : 'border-line'}`}
                />
                <button
                  type="button"
                  onClick={handleVerify}
                  disabled={isLoading}
                  className={`flex h-11 shrink-0 whitespace-nowrap items-center justify-center gap-2 rounded-lg px-4 text-[13px] font-medium transition-colors disabled:cursor-not-allowed ${!codeValidation.valid ? 'bg-surface-highest text-fg-dim' : 'bg-[#FF5722] hover:bg-[#F4511E] text-white'}`}
                >
                  {isLoading ? t('verifying') : t('verify')}
                  {!isLoading && <ArrowRight size={14} className="rtl:rotate-180 shrink-0" />}
                </button>
              </div>
              <p className="mt-3 text-[12px] text-fg-dim">
                {t('enter6DigitCode')}
              </p>
              <ValidationMsg touched={touchedCode} valid={codeValidation.valid} message={codeValidation.message} hideSuccess={true} />
            </div>
          </>
        ) : (
          <>
            <p className="text-[13px] leading-relaxed text-fg-dim">
              {t('backupCodesWarning')}
            </p>
            <div className="grid grid-cols-2 gap-3 bg-surface-4 p-4 sm:p-5 rounded-lg border border-line">
              {tfaBackupCodes.map((code, i) => (
                <code key={i} className="text-[13px] font-mono text-foreground/90 text-center tracking-wider">{code}</code>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={handleCopyCodes} className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${copied ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'border-line text-fg-dim hover:bg-surface-4 hover:text-foreground'}`}>
                {copied ? <Check size={14} className="shrink-0" /> : <Copy size={14} className="shrink-0" />}
                {copied ? t('copied') : t('copyCodes')}
              </button>
              <button type="button" onClick={handleClose} className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white hover:bg-[#F4511E] transition-colors">{t('savedThem')}</button>
            </div>
          </>
        )}
      </div>
    </Drawer>
  );
}
