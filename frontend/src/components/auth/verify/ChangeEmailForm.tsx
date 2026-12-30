'use client';

import React, { useId } from 'react';
import AuthSubmit from '@/components/auth/layout/AuthSubmit';
import AuthField from '@/components/auth/layout/AuthField';
import { useTranslations } from 'next-intl';

interface ChangeEmailFormProps {
  newEmail: string;
  setNewEmail: (v: string) => void;
  password?: string;
  setPassword: (v: string) => void;
  tfaCode?: string;
  setTfaCode: (v: string) => void;
  loginMethod: string;
  hasPassword?: boolean;
  tfaEnabled: boolean;
  onSave: () => void;
  onCancel: () => void;
  loading: boolean;
}

export default function ChangeEmailForm({
  newEmail,
  setNewEmail,
  password = '',
  setPassword,
  tfaCode = '',
  setTfaCode,
  loginMethod,
  hasPassword,
  tfaEnabled,
  onSave,
  onCancel,
  loading,
}: ChangeEmailFormProps) {
  const t = useTranslations('Auth.verify');
  const tAuth = useTranslations('Auth');
  const tCommon = useTranslations('Common');
  const tfaId = useId();
  const isPasswordRequired = hasPassword ?? loginMethod === 'email';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!loading) onSave();
  };

  return (
    <form method="post" onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-4 text-start">
        <AuthField
          label={t('newEmailLabel')}
          type="email"
          name="email"
          autoComplete="email"
          value={newEmail}
          onChange={setNewEmail}
          placeholder={t('newEmailPlaceholder')}
        />

        {isPasswordRequired && (
          <AuthField
            label={t('currentPasswordLabel')}
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            placeholder={tCommon('passwordPlaceholder')}
          />
        )}

        {tfaEnabled && (
          <div className="space-y-2">
            <label htmlFor={tfaId} className="block text-[11px] font-medium text-fg-dim uppercase tracking-wider">
              {t('tfaCodeLabel')}
            </label>
            <input
              id={tfaId}
              type="text"
              dir="ltr"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={tfaCode}
              onChange={(e) => setTfaCode(e.target.value.replace(/\D/g, ''))}
              placeholder={tAuth('code6Placeholder')}
              className="w-full h-[42px] px-[13px] text-center font-mono tracking-[0.2em] bg-surface-1 border border-line-subtle rounded-[7px] text-fg-secondary placeholder-fg-subtle focus:outline-none focus:border-line-focus focus:bg-surface-3 transition-colors"
            />
          </div>
        )}

        <div className="space-y-3 mt-4 sm:mt-6">
          <AuthSubmit disabled={loading}>
            {loading ? tCommon('updating') : t('changeEmailButton')}
          </AuthSubmit>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="w-full h-[42px] bg-surface-card hover:bg-surface-highest disabled:opacity-50 disabled:cursor-not-allowed text-foreground font-semibold rounded-[7px] transition-colors flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]"
          >
            {tCommon('cancel')}
          </button>
        </div>
      </div>
    </form>
  );
}
