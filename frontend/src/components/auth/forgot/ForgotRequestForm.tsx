'use client';
import { Link } from '@/i18n/routing';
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
  const t = useTranslations('Auth.forgot');
  const tCommon = useTranslations('Common');
  const tErrors = useTranslations('Auth.errors');
  const trimmedEmail = email.trim();
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);
  const inlineError = error || (trimmedEmail.length > 0 && !isValidEmail ? tErrors('emailInvalid') : null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || !isValidEmail) return;
    onRequest();
  };

  return (
    <form method="post" onSubmit={handleSubmit} className="space-y-4">
      <div>
        <AuthField
          label={tCommon('email')}
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={setEmail}
          placeholder={tCommon('emailPlaceholder')}
        />
        {inlineError && (
          <p role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">
            {inlineError}
          </p>
        )}
      </div>
      <div className="space-y-3 pt-2">
        <AuthSubmit disabled={loading || !isValidEmail}>
          {loading ? tCommon('sending') : t('submitRequest')}
        </AuthSubmit>
      </div>
      <div className="mt-6 text-[12px] text-fg-dim text-start">
        {t('rememberedPassword')}
        <Link
          href="/login"
          className="inline-flex min-h-[44px] sm:min-h-0 items-center text-[#FF5722] hover:text-[#F4511E] transition-colors font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] rounded"
        >
          {t('backToLogin')}
        </Link>
      </div>
    </form>
  );
}
