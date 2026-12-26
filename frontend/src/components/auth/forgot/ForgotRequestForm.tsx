'use client';
import { useRouter } from '@/i18n/routing';
import AuthSubmit from '@/components/auth/layout/AuthSubmit';
import AuthField from '@/components/auth/layout/AuthField';
import { useTranslations } from 'next-intl';

interface ForgotRequestFormProps {
  email: string;
  setEmail: (e: string) => void;
  onRequest: () => void;
  loading: boolean;
  error?: string | null;
}

export default function ForgotRequestForm({ email, setEmail, onRequest, loading, error }: ForgotRequestFormProps) {
  const router = useRouter();
  const t = useTranslations('Auth.forgot');
  const tCommon = useTranslations('Common');
  const tErrors = useTranslations('Auth.errors');
  const trimmedEmail = email.trim();
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);
  const inlineError = error || (trimmedEmail.length > 0 && !isValidEmail ? tErrors('emailInvalid') : null);

  return (
    <div className="space-y-4">
      <div>
        <AuthField label={tCommon('email')} type="email" name="email" autoComplete="email" value={email} onChange={setEmail} placeholder={tCommon('emailPlaceholder')} />
        {inlineError && (
          <p role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">
            {inlineError}
          </p>
        )}
      </div>
      <div className="space-y-3 pt-2">
        <AuthSubmit disabled={loading || !isValidEmail} onClick={onRequest}>
          {loading ? tCommon('sending') : t('submitRequest')}
        </AuthSubmit>
      </div>
      <div className="mt-6 text-[12px] text-fg-dim text-start">
        {t('rememberedPassword')}<button type="button" onClick={() => router.replace('/login')} className="text-[#FF5722] hover:text-[#F4511E] transition-colors font-medium">{t('backToLogin')}</button>
      </div>
    </div>
  );
}
