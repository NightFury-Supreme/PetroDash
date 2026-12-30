'use client';
import { useState, useEffect, useMemo } from 'react';
import { z } from 'zod';
import { AlertCircle, Check } from 'lucide-react';
import { useSearchParams, Link } from '@/i18n/routing';
import AuthField from '@/components/auth/layout/AuthField';
import AuthSubmit from '@/components/auth/layout/AuthSubmit';
import { OAuthButtons } from '@/components/auth/layout/OAuthButtons';
import { useToast } from '@/components/ui/ToastProvider';
import { useRegister } from '@/hooks/auth';
import { useCheckUsername } from '@/hooks/profile';
import { useAppConfig } from '@/hooks/useAppConfig';
import { useTranslations } from 'next-intl';
import { extractReferralCode } from '@/utils/referral';
import { sanitizeRedirect } from '@/utils/sanitizeRedirect';
import { LegalAgreementNotice } from '@/components/legal';

type RegisterFormState = {
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  password: string;
};

const USERNAME_PATTERN = /^[a-zA-Z0-9_-]+$/;
const USERNAME_STATUS_ID = 'register-username-status';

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
      username: z
        .string()
        .trim()
        .min(3, tErrors('usernameShort'))
        .max(30, tErrors('usernameLong'))
        .regex(USERNAME_PATTERN, tErrors('usernameInvalid')),
      firstName: z.string().trim().min(1, tErrors('firstNameRequired')),
      lastName: z.string().trim().min(1, tErrors('lastNameRequired')),
      password: strongPassword,
    });
  }, [tErrors]);

  const trimmedUsername = form.username.trim();
  const isUsernameFormatValid =
    trimmedUsername.length >= 3 &&
    trimmedUsername.length <= 30 &&
    USERNAME_PATTERN.test(trimmedUsername);

  const { availability: usernameAvail } = useCheckUsername(
    form.username,
    '',
    true,
    isUsernameFormatValid
  );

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

  const usernameHint = (() => {
    if (fieldErrors.username || !isUsernameFormatValid || usernameAvail === 'idle') return undefined;
    if (usernameAvail === 'checking') {
      return (
        <span id={USERNAME_STATUS_ID} role="status" aria-live="polite" className="mt-1 flex items-center gap-1.5 text-[11px] leading-4 text-fg-dim">
          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full border-[1.5px] border-current border-t-transparent animate-spin" />
          <span>{t('checkingUsername')}</span>
        </span>
      );
    }
    if (usernameAvail === 'available') {
      return (
        <span id={USERNAME_STATUS_ID} role="status" aria-live="polite" className="mt-1 flex items-center gap-1.5 text-[11px] leading-4 text-emerald-600 dark:text-emerald-400">
          <Check size={11} aria-hidden="true" className="shrink-0" />
          <span>{t('usernameAvailable')}</span>
        </span>
      );
    }
    if (usernameAvail === 'taken') {
      return (
        <span id={USERNAME_STATUS_ID} role="status" aria-live="polite" className="mt-1 flex items-center gap-1.5 text-[11px] leading-4 text-red-600 dark:text-red-400">
          <AlertCircle size={11} aria-hidden="true" className="shrink-0" />
          <span>{t('usernameTaken')}</span>
        </span>
      );
    }
    return (
      <span id={USERNAME_STATUS_ID} role="status" aria-live="polite" className="mt-1 flex items-center gap-1.5 text-[11px] leading-4 text-amber-600 dark:text-amber-400">
        <AlertCircle size={11} aria-hidden="true" className="shrink-0" />
        <span>{t('usernameCheckError')}</span>
      </span>
    );
  })();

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
    if (usernameAvail === 'taken') {
      setFieldErrors({ username: t('usernameTaken') });
      return;
    }
    if (usernameAvail === 'checking') return;
    const ref = extractReferralCode(search);
    await register(parsed.data, ref);
  };

  const showEmailRegister = settings?.emailLogin ?? true;
  const showOAuth = configLoading || Boolean(settings?.discord?.enabled || settings?.google?.enabled);
  const safeRedirect = search?.get('redirect') ? sanitizeRedirect(search.get('redirect'), '') : '';
  const loginHref = safeRedirect ? `/login?redirect=${encodeURIComponent(safeRedirect)}` : '/login';
  const submitDisabled = loading || usernameAvail === 'checking' || usernameAvail === 'taken';

  return (
    <div className="w-full">
      <div className="text-start mb-5 sm:mb-6 lg:mb-4">
        <h2 className="text-2xl font-bold mb-1.5 tracking-tight">{t('title')}</h2>
        <p className="text-[13px] text-fg-dim">{t('subtitle')}</p>
      </div>
      {showEmailRegister && (
        <form method="post" onSubmit={onSubmit} noValidate className="flex flex-col gap-3 lg:gap-2">
          <AuthField
            label={tCommon('email')}
            name="email"
            type="email"
            required
            autoComplete="email"
            className="mb-0"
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
            className="mb-0"
            value={form.username}
            onChange={(v) => {
              setForm({ ...form, username: v });
              if (fieldErrors.username) {
                setFieldErrors((prev) => {
                  const next = { ...prev };
                  delete next.username;
                  return next;
                });
              }
            }}
            onBlur={() => validateField('username')}
            placeholder={t('usernamePlaceholder')}
            error={fieldErrors.username}
            hint={usernameHint}
            ariaInvalid={usernameAvail === 'taken'}
            ariaDescribedBy={usernameHint ? USERNAME_STATUS_ID : undefined}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-3">
            <AuthField
              label={t('firstNameLabel')}
              name="firstName"
              required
              autoComplete="given-name"
              className="mb-0"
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
              className="mb-0"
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
            className="mb-0"
            value={form.password}
            onChange={(v) => setForm({ ...form, password: v })}
            onBlur={() => validateField('password')}
            placeholder={tCommon('passwordPlaceholder')}
            error={fieldErrors.password}
          />
          <AuthSubmit disabled={submitDisabled}>{loading ? tCommon('loading') : t('submitButton')}</AuthSubmit>
        </form>
      )}
      {showOAuth && (
        <div className={showEmailRegister ? '' : 'space-y-4'}>
          {showEmailRegister && (
            <div className="relative my-4 sm:my-5 lg:my-3.5">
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
        <div className="text-[12px] text-fg-dim text-start mt-4 lg:mt-3">
          {t('hasAccount')} <Link href={loginHref} className="text-[#FF5722] hover:text-[#F4511E] transition-colors font-medium rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]">{t('loginLink')}</Link>
        </div>
      )}
      <LegalAgreementNotice action="register" className="mt-4 lg:mt-3" />
    </div>
  );
}
