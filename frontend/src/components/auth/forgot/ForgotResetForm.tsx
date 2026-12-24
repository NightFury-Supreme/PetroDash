'use client';
import { useRouter } from '@/i18n/routing';
import AuthSubmit from '@/components/auth/layout/AuthSubmit';
import AuthField from '@/components/auth/layout/AuthField';
import { useTranslations } from 'next-intl';

interface ForgotResetFormProps {
  email: string;
  setEmail: (e: string) => void;
  code: string;
  setCode: (c: string) => void;
  password: string;
  setPassword: (p: string) => void;
  confirm: string;
  setConfirm: (c: string) => void;
  onReset: () => void;
  onResend: () => void;
  loading: boolean;
  resendLoading: boolean;
  rateLimit: number;
}

export default function ForgotResetForm({
  email,
  setEmail,
  code,
  setCode,
  password,
  setPassword,
  confirm,
  setConfirm,
  onReset,
  onResend,
  loading,
  resendLoading,
  rateLimit,
}: ForgotResetFormProps) {
  const router = useRouter();
  const t = useTranslations('Auth.forgot');
  const tAuth = useTranslations('Auth');
  const tCommon = useTranslations('Common');

  return (
    <div className="space-y-4">
      <AuthField label={tCommon('email')} value={email} onChange={setEmail} placeholder={tCommon('emailPlaceholder')} />

      <div className="space-y-2 text-left">
        <label className="block text-[11px] font-medium text-fg-dim uppercase tracking-wider">{tCommon('codeLabel')}</label>
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
          placeholder={tAuth('code8Placeholder')}
          maxLength={8}
          className="w-full h-[42px] px-[13px] text-center font-mono tracking-widest bg-surface-1 border border-line-subtle rounded-[7px] text-fg-secondary placeholder-fg-subtle focus:outline-none focus:border-line-focus focus:bg-surface-3 transition-colors"
          style={{ letterSpacing: '0.5em' }}
        />
      </div>

      <AuthField type="password" label={tCommon('password')} value={password} onChange={setPassword} placeholder={t('passwordPlaceholder')} />
      <AuthField type="password" label={t('confirmLabel')} value={confirm} onChange={setConfirm} placeholder={t('confirmPlaceholder')} />

      <div className="space-y-3 pt-2">
        <AuthSubmit disabled={loading || code.length !== 8 || !password || password !== confirm} onClick={onReset}>
          {loading ? tCommon('updating') : t('submitReset')}
        </AuthSubmit>
        <button
          type="button"
          onClick={onResend}
          disabled={resendLoading || rateLimit > 0}
          className="w-full h-[42px] bg-surface-card hover:bg-surface-highest disabled:opacity-50 disabled:cursor-not-allowed text-foreground font-semibold rounded-[7px] transition-colors flex items-center justify-center gap-2"
        >
          {resendLoading
            ? tCommon('sending')
            : rateLimit > 0
              ? tCommon('resendIn', { time: `${rateLimit}${tAuth('secondsShort')}` })
              : t('resendCode')}
        </button>
      </div>

      <div className="mt-6 text-[12px] text-fg-dim text-start">
        {t('rememberedPassword')}
        <button type="button" onClick={() => router.replace('/login')} className="text-[#FF5722] hover:text-[#F4511E] transition-colors font-medium">
          {t('backToLogin')}
        </button>
      </div>
    </div>
  );
}
