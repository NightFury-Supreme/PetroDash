import React, { useState, useEffect, useId, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { Mail } from 'lucide-react';
import { useToast } from "@/components/ui/ToastProvider";
import { Drawer } from '@/components/ui/Drawer';
import { ValidationMsg } from '../ui/ValidationMsg';

export function ChangeEmailDrawer({
  isOpen,
  onClose,
  tfaEnabled,
  loginMethod,
  hasPassword,
  changeEmail,
  verifyEmailChange,
}: {
  isOpen: boolean;
  onClose: () => void;
  tfaEnabled?: boolean;
  loginMethod?: string;
  hasPassword?: boolean;
  changeEmail: (newEmail: string, password?: string, tfa?: string) => Promise<{ requiresVerification: boolean } | void>;
  verifyEmailChange?: (newEmail: string, code: string) => Promise<void>;
}) {
  const t = useTranslations('Profile');
  const tCommon = useTranslations('Common');
  const tError = useTranslations('GlobalErrors');
  const tErrorBackend = useTranslations('BackendErrors');
  const emailId = useId();
  const passwordId = useId();
  const tfaId = useId();
  const verifyId = useId();
  const isPasswordRequired = hasPassword ?? loginMethod === 'email';
  const [step, setStep] = useState<1 | 2>(1);
  const [newEmail, setNewEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [tfaCode, setTfaCode] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [touchedEmail, setTouchedEmail] = useState(false);
  const [touchedCurrent, setTouchedCurrent] = useState(false);
  const [touchedTfa, setTouchedTfa] = useState(false);
  const [touchedVerify, setTouchedVerify] = useState(false);
  const { showError, showSuccess } = useToast();

  useEffect(() => {
    if (!isOpen) {
      const timer = setTimeout(() => {
        setStep(1);
        setNewEmail('');
        setCurrentPassword('');
        setTfaCode('');
        setVerifyCode('');
        setUseBackupCode(false);
        setTouchedEmail(false);
        setTouchedCurrent(false);
        setTouchedTfa(false);
        setTouchedVerify(false);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const emailValidation = useMemo(() => {
    if (!newEmail) return { valid: false, message: tError('newEmailRequired') };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) return { valid: false, message: tError('invalidEmail') };
    return { valid: true, message: tError('validEmailFormat') };
  }, [newEmail, tError]);

  const currentValidation = useMemo(() => {
    if (!isPasswordRequired) return { valid: true, message: '' };
    if (!currentPassword) return { valid: false, message: tError('currentPasswordRequired') };
    return { valid: true, message: tError('currentPasswordEntered') };
  }, [currentPassword, isPasswordRequired, tError]);

  const tfaValidation = useMemo(() => {
    if (!tfaEnabled) return { valid: true, message: '' };
    if (!tfaCode) return { valid: false, message: useBackupCode ? tError('backupCodeRequired') : tError('tfaCodeRequired') };
    if (useBackupCode && tfaCode.length !== 8) return { valid: false, message: tError('enter8CharBackupCode') };
    if (!useBackupCode && tfaCode.length !== 6) return { valid: false, message: tError('enter6DigitAuthCode') };
    return { valid: true, message: useBackupCode ? tError('8CharBackupCodeEntered') : tError('6DigitCodeEntered') };
  }, [tfaCode, tfaEnabled, useBackupCode, tError]);

  const verifyValidation = useMemo(() => {
    if (!verifyCode) return { valid: false, message: tError('verificationCodeRequired') };
    if (verifyCode.length !== 8) return { valid: false, message: tError('codeExactly8Char') };
    return { valid: true, message: tError('validCodeFormat') };
  }, [verifyCode, tError]);

  const isStep1Valid = emailValidation.valid && currentValidation.valid && tfaValidation.valid;
  const isStep2Valid = verifyValidation.valid;

  const handleClose = () => {
    onClose();
    setNewEmail('');
    setCurrentPassword('');
    setTfaCode('');
    setVerifyCode('');
    setStep(1);
  };

  const handleUpdate = async () => {
    setTouchedEmail(true);
    if (isPasswordRequired) setTouchedCurrent(true);
    setTouchedTfa(true);
    if (!isStep1Valid) return;
    setIsLoading(true);
    try {
      const result = await changeEmail(newEmail, currentPassword, tfaCode);
      if (result && result.requiresVerification) {
        setStep(2);
      } else {
        showSuccess(t('emailUpdatedSuccess'));
        handleClose();
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '';
      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('error')));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerify = async () => {
    setTouchedVerify(true);
    if (!isStep2Valid || !verifyEmailChange) return;
    setIsLoading(true);
    try {
      await verifyEmailChange(newEmail, verifyCode);
      showSuccess(t('emailVerifiedSuccess'));
      handleClose();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '';
      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('error')));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Drawer isOpen={isOpen} onClose={handleClose} title={t('changeEmail')} subtitle={step === 1 ? t('updateEmailDesc') : t('verifyNewEmailDesc')} icon={<Mail className="text-[#FF5722]" size={20} />}>
      <div className="grid gap-6 mt-2">
        {step === 1 ? (
          <>
            <div>
              <label htmlFor={emailId} className="block text-[11px] uppercase tracking-wider text-fg-dim mb-2 font-medium">{t('newEmailAddress')}</label>
              <input
                id={emailId}
                type="email"
                autoComplete="email"
                value={newEmail}
                onChange={(e) => { setNewEmail(e.target.value); setTouchedEmail(true); }}
                onBlur={() => setTouchedEmail(true)}
                disabled={isLoading}
                className={`w-full h-11 rounded-lg border bg-surface-4 px-4 text-[13px] text-foreground outline-none focus:border-[#FF5722] transition-colors disabled:opacity-50 ${touchedEmail && !emailValidation.valid ? 'border-red-400/30' : 'border-line'}`}
                placeholder={t('placeholderNewEmail')}
              />
              <ValidationMsg touched={touchedEmail} valid={emailValidation.valid} message={emailValidation.message} />
            </div>
            {isPasswordRequired && (
              <div>
                <label htmlFor={passwordId} className="block text-[11px] uppercase tracking-wider text-fg-dim mb-2 font-medium">{t('currentPassword')}</label>
                <input
                  id={passwordId}
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => { setCurrentPassword(e.target.value); setTouchedCurrent(true); }}
                  onBlur={() => setTouchedCurrent(true)}
                  disabled={isLoading}
                  className={`w-full h-11 rounded-lg border bg-surface-4 px-4 text-[13px] text-foreground outline-none focus:border-[#FF5722] transition-colors disabled:opacity-50 ${touchedCurrent && !currentValidation.valid ? 'border-red-400/30' : 'border-line'}`}
                  placeholder={t('placeholderPassword')}
                />
                <ValidationMsg touched={touchedCurrent} valid={currentValidation.valid} message={currentValidation.message} hideSuccess={true} />
              </div>
            )}
            {tfaEnabled && (
              <div>
                <div className="flex justify-between items-end mb-2">
                  <label htmlFor={tfaId} className="block text-[11px] uppercase tracking-wider text-fg-dim font-medium">{useBackupCode ? t('backupCode') : t('tfaCode')}</label>
                  <button type="button" onClick={() => { setUseBackupCode(!useBackupCode); setTfaCode(''); setTouchedTfa(false); }} className="text-[12px] font-medium text-[#FF5722] hover:text-[#F4511E] transition-colors">
                    {useBackupCode ? t('use2faCode') : t('useBackupCode')}
                  </button>
                </div>
                <input
                  id={tfaId}
                  type="text"
                  autoComplete="one-time-code"
                  maxLength={useBackupCode ? 8 : 6}
                  value={tfaCode}
                  onChange={(e) => { setTfaCode(e.target.value.replace(useBackupCode ? /[^0-9a-fA-F]/g : /\D/g, '')); setTouchedTfa(true); }}
                  onBlur={() => setTouchedTfa(true)}
                  disabled={isLoading}
                  className={`w-full h-11 rounded-lg border bg-surface-4 px-4 text-[14px] text-foreground outline-none focus:border-[#FF5722] transition-colors tracking-[0.2em] font-mono text-center disabled:opacity-50 ${touchedTfa && !tfaValidation.valid ? 'border-red-400/30' : 'border-line'}`}
                  placeholder={useBackupCode ? t('placeholderBackup') : t('placeholder123456')}
                />
                <ValidationMsg touched={touchedTfa} valid={tfaValidation.valid} message={tfaValidation.message} hideSuccess={true} />
              </div>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={handleUpdate} disabled={isLoading || !isStep1Valid} className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${(!isStep1Valid) ? 'bg-surface-highest text-fg-dim cursor-not-allowed' : 'bg-[#FF5722] hover:bg-[#F4511E] text-white disabled:opacity-50'}`}>
                {isLoading ? <span className="h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" /> : t('changeEmail')}
              </button>
            </div>
          </>
        ) : (
          <>
            <div>
              <p className="text-sm text-fg-dim mb-4 leading-relaxed">
                {t('codeSentTo')} <span className="text-foreground font-medium">{newEmail}</span>.
              </p>
              <label htmlFor={verifyId} className="block text-[11px] uppercase tracking-wider text-fg-dim mb-2 font-medium">{t('verificationCode')}</label>
              <input
                id={verifyId}
                type="text"
                autoComplete="one-time-code"
                maxLength={8}
                value={verifyCode}
                onChange={(e) => { setVerifyCode(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase()); setTouchedVerify(true); }}
                onBlur={() => setTouchedVerify(true)}
                disabled={isLoading}
                className={`w-full h-11 rounded-lg border bg-surface-4 px-4 text-[14px] text-foreground outline-none focus:border-[#FF5722] transition-colors tracking-[0.2em] font-mono text-center disabled:opacity-50 ${touchedVerify && !verifyValidation.valid ? 'border-red-400/30' : 'border-line'}`}
                placeholder={t('placeholderA1B2C3D4')}
              />
              <ValidationMsg touched={touchedVerify} valid={verifyValidation.valid} message={verifyValidation.message} />
            </div>
            
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={() => setStep(1)} disabled={isLoading} className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-line px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-fg-dim hover:bg-surface-4 hover:text-fg-secondary transition-colors disabled:opacity-50 bg-transparent">{t('back')}</button>
              <button type="button" onClick={handleVerify} disabled={isLoading || !isStep2Valid} className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${(!isStep2Valid) ? 'bg-surface-highest text-fg-dim cursor-not-allowed' : 'bg-[#FF5722] hover:bg-[#F4511E] text-white disabled:opacity-50'}`}>
                {isLoading ? <span className="h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" /> : t('verifyAndSave')}
              </button>
            </div>
          </>
        )}
      </div>
    </Drawer>
  );
}
