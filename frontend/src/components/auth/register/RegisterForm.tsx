'use client';
import { useState, useEffect, useMemo } from 'react';
import { z } from 'zod';
import { useSearchParams, Link } from '@/i18n/routing';
import AuthField from '@/components/auth/layout/AuthField';
import AuthSubmit from '@/components/auth/layout/AuthSubmit';
import { OAuthButtons } from '@/components/auth/layout/OAuthButtons';
import { useToast } from '@/components/ui/ToastProvider';
import { useRegister } from '@/hooks/auth';
import { useAppConfig } from '@/hooks/useAppConfig';
import { useTranslations } from 'next-intl';
import { extractReferralCode } from '@/utils/referral';
import { sanitizeRedirect } from '@/utils/sanitizeRedirect';

type RegisterFormState = {
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  password: string;
};

export default function RegisterForm() {
  const search = useSearchParams();
  const { config, loading: configLoading } = useAppConfig();
  const settings = config.auth;
  const { showError } = useToast();
  const { register, loading, fieldErrors, setFieldErrors } = useRegister();
  const [form, setForm] = useState<RegisterFormState>({ email: '', username: '', firstName: '', lastName: '', password: '' });

  useEffect(() => {
    extractReferralCode(search);
  }, [search]);

  const t = useTranslations('Auth.register');
  const tCommon = useTranslations('Common');
  const tErrors = useTranslations('Auth.errors');

  const schema = useMemo(() => {
    const strongPassword = z
      .string()
      .min(12, tErrors('passwordShort'))
      .regex(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).+$/, tErrors('passwordWeak'));

    return z.object({
      email: z.string().trim().email(tErrors('emailInvalid')),
      username: z.string().trim().min(3, tErrors('usernameShort')).max(30, tErrors('usernameLong')),
      firstName: z.string().trim().min(1, tErrors('firstNameRequired')),
      lastName: z.string().trim().min(1, tErrors('lastNameRequired')),
      password: strongPassword,
    });
  }, [tErrors]);

  const validateField = (key: keyof RegisterFormState) => {
    const fieldSchema = schema.shape[key];
    const parsed = fieldSchema.safeParse(form[key]);
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (parsed.success) delete next[key];
      else next[key] = parsed.error.issues[0]?.message;
      return next;
    });
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const errs: Partial<Record<keyof RegisterFormState, string>> = {};
      parsed.error.issues.forEach((i) => {
        const k = i.path[0] as keyof RegisterFormState;
        if (!errs[k]) errs[k] = i.message;
      });
      setFieldErrors(errs);
      return;
    }
    const ref = extractReferralCode(search);
    await register(parsed.data, ref);
  };

  const showEmailRegister = settings?.emailLogin ?? true;
  const showOAuth = configLoading || Boolean(settings?.discord?.enabled || settings?.google?.enabled);
  const safeRedirect = search?.get('redirect') ? sanitizeRedirect(search.get('redirect'), '') : '';
  const loginHref = safeRedirect ? `/login?redirect=${encodeURIComponent(safeRedirect)}` : '/login';

  return (
    <div className="w-full">
      <div className="text-start mb-8">
        <h2 className="text-2xl font-bold mb-1.5 tracking-tight">{t('title')}</h2>
        <p className="text-[13px] text-fg-dim">{t('subtitle')}</p>
      </div>
      {showEmailRegister && (
        <form onSubmit={onSubmit} className="space-y-4">
          <AuthField
            label={tCommon('email')}
            name="email"
            type="email"
            required
            autoComplete="email"
            value={form.email}
            onChange={(v) => setForm({ ...form, email: v })}
            onBlur={() => validateField('email')}
            placeholder={tCommon('emailPlaceholder')}
            error={fieldErrors.email}
          />
          <AuthField
            label={t('usernameLabel')}
            name="username"
            required
            minLength={3}
            maxLength={30}
            autoComplete="username"
            value={form.username}
            onChange={(v) => setForm({ ...form, username: v })}
            onBlur={() => validateField('username')}
            placeholder={t('usernamePlaceholder')}
            error={fieldErrors.username}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AuthField
              label={t('firstNameLabel')}
              name="firstName"
              required
              autoComplete="given-name"
              value={form.firstName}
              onChange={(v) => setForm({ ...form, firstName: v })}
              onBlur={() => validateField('firstName')}
              placeholder={t('firstNamePlaceholder')}
              error={fieldErrors.firstName}
            />
            <AuthField
              label={t('lastNameLabel')}
              name="lastName"
              required
              autoComplete="family-name"
              value={form.lastName}
              onChange={(v) => setForm({ ...form, lastName: v })}
              onBlur={() => validateField('lastName')}
              placeholder={t('lastNamePlaceholder')}
              error={fieldErrors.lastName}
            />
          </div>
          <AuthField
            label={tCommon('password')}
            name="password"
            type="password"
            required
            minLength={12}
            autoComplete="new-password"
            value={form.password}
            onChange={(v) => setForm({ ...form, password: v })}
            onBlur={() => validateField('password')}
            placeholder={tCommon('passwordPlaceholder')}
            error={fieldErrors.password}
          />
          <AuthSubmit disabled={loading}>{loading ? tCommon('loading') : t('submitButton')}</AuthSubmit>
        </form>
      )}
      {showOAuth && (
        <div className={showEmailRegister ? '' : 'space-y-4'}>
          {showEmailRegister && (
            <div className="relative my-6">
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
      {!configLoading && !showEmailRegister && !showOAuth && (
        <div className="text-center text-fg-dim text-[13px]">
          <p>{t('noMethods')}</p>
          <p className="text-[12px] mt-1">{tCommon('contactAdmin')}</p>
        </div>
      )}
      {showEmailRegister && (
        <div className="text-[12px] text-fg-dim text-start mt-6">
          {t('hasAccount')} <Link href={loginHref} className="text-[#FF5722] hover:text-[#F4511E] transition-colors font-medium">{t('loginLink')}</Link>
        </div>
      )}
    </div>
  );
}
