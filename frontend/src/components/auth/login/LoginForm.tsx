'use client';
import { useState, useMemo } from 'react';
import { z } from 'zod';
import { Link, useSearchParams } from '@/i18n/routing';
import AuthField from '@/components/auth/layout/AuthField';
import AuthSubmit from '@/components/auth/layout/AuthSubmit';
import { OAuthButtons } from '@/components/auth/layout/OAuthButtons';
import { useToast } from '@/components/ui/ToastProvider';
import { useLogin, type LoginResponse } from '@/hooks/auth';
import { useAppConfig } from '@/hooks/useAppConfig';
import { useTranslations } from 'next-intl';
import { extractReferralCode } from '@/utils/referral';
import { LegalAgreementNotice } from '@/components/legal';

type LoginForm = { emailOrUsername: string; password: string };
type FieldErrors = Partial<Record<keyof LoginForm, string>>;

export default function LoginForm({ onSuccess, onRequires2FA }: { onSuccess: (token: string, data?: LoginResponse) => void; onRequires2FA: (tempToken: string) => void }) {
  const searchParams = useSearchParams();
  const redirect = searchParams?.get('redirect') || null;
  const { config } = useAppConfig();
  const settings = config.auth;
  const { showError } = useToast();
  const { login, loading } = useLogin({ onSuccess, onRequires2FA });
  const t = useTranslations('Auth.login');
  const tCommon = useTranslations('Common');
  const tErrors = useTranslations('Auth.errors');
  const [form, setForm] = useState<LoginForm>({ emailOrUsername: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const ref = useMemo(() => extractReferralCode(searchParams), [searchParams]);

  const registerHref = useMemo(() => {
    const params = new URLSearchParams();
    if (ref) params.set('ref', ref);
    if (redirect && !redirect.startsWith('/join/')) {
      params.set('redirect', redirect);
    }
    const qs = params.toString();
    return qs ? `/register?${qs}` : '/register';
  }, [ref, redirect]);

  const schema = useMemo(() => z.object({
    emailOrUsername: z.string().trim().min(1, tErrors('emailOrUsernameRequired')),
    password: z.string().min(1, tErrors('passwordRequired')),
  }), [tErrors]);

  const validateField = (key: keyof LoginForm, force = false) => {
    const val = form[key];
    if (!force && val.trim().length === 0 && !fieldErrors[key]) {
      return;
    }
    const parsed = schema.shape[key].safeParse(val);
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (parsed.success) delete next[key];
      else next[key] = parsed.error.issues[0]?.message;
      return next;
    });
  };

  const handleFieldChange = (key: keyof LoginForm, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      const parsed = schema.shape[key].safeParse(value);
      if (parsed.success) {
        setFieldErrors((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
    }
  };

  const showEmailLogin = settings?.emailLogin ?? true;
  const showOAuth = (settings?.discord?.enabled || settings?.google?.enabled) ?? false;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const errs: FieldErrors = {};
      parsed.error.issues.forEach((i) => {
        const k = i.path[0] as keyof LoginForm;
        if (!errs[k]) errs[k] = i.message;
      });
      setFieldErrors(errs);
      return;
    }
    await login(parsed.data);
  };

  return (
    <div className="w-full">
      <div className="text-start mb-6 sm:mb-8">
        <h2 className="text-2xl font-bold mb-1.5 tracking-tight">{t('title')}</h2>
        <p className="text-[13px] text-fg-dim">{t('subtitle')}</p>
      </div>
      {showEmailLogin && (
        <form method="post" onSubmit={onSubmit} className="space-y-4">
          <AuthField
            label={t('emailOrUsernameLabel')}
            name="username"
            autoComplete="username"
            value={form.emailOrUsername}
            onChange={(v) => handleFieldChange('emailOrUsername', v)}
            onBlur={() => validateField('emailOrUsername')}
            placeholder={t('emailOrUsernamePlaceholder')}
            error={fieldErrors.emailOrUsername}
          />
          <AuthField
            label={tCommon('password')}
            name="password"
            type="password"
            autoComplete="current-password"
            value={form.password}
            onChange={(v) => handleFieldChange('password', v)}
            onBlur={() => validateField('password')}
            placeholder={tCommon('passwordPlaceholder')}
            error={fieldErrors.password}
          />
          <div className="text-end text-[12px] mt-1 mb-4">
            <Link href="/forgot" className="text-fg-dim hover:text-[#FF5722] transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]">{t('forgotPassword')}</Link>
          </div>
          <AuthSubmit disabled={loading}>{loading ? tCommon('loading') : t('submitButton')}</AuthSubmit>
        </form>
      )}
      {showOAuth && (
        <div className={showEmailLogin ? '' : 'space-y-4'}>
          {showEmailLogin && (
            <div className="relative my-5 sm:my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-line" />
              </div>
              <div className="relative flex justify-center text-[11px] uppercase tracking-wider font-semibold">
                <span className="px-3 bg-background text-fg-subtle">{tCommon('orContinueWith')}</span>
              </div>
            </div>
          )}
          <OAuthButtons onError={showError} />
        </div>
      )}
      {!showEmailLogin && !showOAuth && (
        <div className="text-center text-fg-dim text-[13px]">
          <p>{t('noMethods')}</p>
          <p className="text-[12px] mt-1">{tCommon('contactAdmin')}</p>
        </div>
      )}
      {showEmailLogin && (
        <div className="text-[12px] text-fg-dim text-start mt-6">
          {t('noAccount')} <Link href={registerHref} className="text-[#FF5722] hover:text-[#F4511E] transition-colors font-medium rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]">{t('registerLink')}</Link>
        </div>
      )}
      <LegalAgreementNotice action="login" className="mt-5" />
    </div>
  );
}
