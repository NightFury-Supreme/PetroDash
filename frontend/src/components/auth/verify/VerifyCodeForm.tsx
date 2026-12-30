'use client';
import { Pencil } from 'lucide-react';
import AuthSubmit from '@/components/auth/layout/AuthSubmit';
import { useTranslations } from 'next-intl';

interface VerifyCodeFormProps {
  email: string;
  code: string;
  setCode: (c: string) => void;
  codeSent: boolean;
  onChangeEmailRequest: () => void;
  onVerify: () => void;
  onResend: () => void;
  loading: boolean;
  resendLoading: boolean;
  rateLimit: number;
}

export default function VerifyCodeForm({
  email,
  code,
  setCode,
  codeSent,
  onChangeEmailRequest,
  onVerify,
  onResend,
  loading,
  resendLoading,
  rateLimit,
}: VerifyCodeFormProps) {
  const t = useTranslations('Auth.verify');
  const tAuth = useTranslations('Auth');
  const tCommon = useTranslations('Common');

  const formattedCooldown = `${Math.floor(rateLimit / 60) > 0 ? `${Math.floor(rateLimit / 60)}${tAuth('minutesShort')} ` : ''}${rateLimit % 60}${tAuth('secondsShort')}`;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 py-1 text-start">
        <div className="min-w-0 pe-2">
          <span className="text-fg-dim block text-[10px] uppercase tracking-wider mb-0.5 font-medium">{t('lblEmail')}</span>
          <span className="block truncate font-medium text-fg-secondary text-[13px]">{email}</span>
        </div>
        <button
          type="button"
          onClick={onChangeEmailRequest}
          aria-label={t('btnEdit')}
          title={t('btnEdit')}
          className="shrink-0 p-1.5 text-fg-dim hover:text-[#FF5722] transition-colors rounded hover:bg-surface-5 cursor-pointer"
        >
          <Pencil size={14} />
        </button>
      </div>

      {codeSent && (
        <div className="space-y-2 pt-2 text-start">
          <label className="block text-[11px] font-medium text-fg-dim uppercase tracking-wider">{tCommon('codeLabel')}</label>
          <input
            type="text"
            dir="ltr"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
            placeholder={tAuth('code8Placeholder')}
            maxLength={8}
            className="w-full h-[42px] px-[13px] text-center font-mono tracking-[0.2em] bg-surface-1 border border-line-subtle rounded-[7px] text-fg-secondary placeholder-fg-subtle focus:outline-none focus:border-line-focus focus:bg-surface-3 transition-colors"
          />
        </div>
      )}

      <div className="space-y-3 pt-2">
        {codeSent && (
          <AuthSubmit disabled={loading || code.length !== 8} onClick={onVerify}>
            {loading ? tCommon('loading') : t('submitButton')}
          </AuthSubmit>
        )}
        <button
          type="button"
          onClick={onResend}
          disabled={resendLoading || rateLimit > 0}
          className={`w-full h-[42px] font-semibold rounded-[7px] transition-colors flex items-center justify-center gap-2 ${
            codeSent
              ? 'bg-surface-card hover:bg-surface-highest text-foreground disabled:opacity-50 disabled:cursor-not-allowed'
              : 'bg-[#FF5722] hover:bg-[#F4511E] text-white disabled:bg-surface-highest disabled:text-fg-dim disabled:cursor-not-allowed'
          }`}
        >
          {resendLoading
            ? tCommon('sending')
            : rateLimit > 0
              ? tCommon('resendIn', { time: formattedCooldown })
              : codeSent
                ? t('resendLink')
                : t('sendVerifyBtn')}
        </button>
      </div>

      <div className="mt-6 text-[11px] text-fg-dim text-center">
        {t('helpText')}
      </div>
    </div>
  );
}
