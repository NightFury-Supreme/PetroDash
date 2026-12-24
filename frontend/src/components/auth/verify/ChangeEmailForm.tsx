'use client';

import React from 'react';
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
  tfaEnabled,
  onSave,
  onCancel,
  loading,
}: ChangeEmailFormProps) {
  const t = useTranslations('Auth.verify');
  const tAuth = useTranslations('Auth');
  const tCommon = useTranslations('Common');

  return (
    <div className="space-y-4">
      <div className="space-y-4 text-left">
        <AuthField
          label={t('newEmailLabel')}
          type="email"
          value={newEmail}
          onChange={setNewEmail}
          placeholder={t('newEmailPlaceholder')}
        />

        {loginMethod === 'email' && (
          <AuthField
            label={t('currentPasswordLabel')}
            type="password"
            value={password}
            onChange={setPassword}
            placeholder={tCommon('passwordPlaceholder')}
          />
        )}

        {tfaEnabled && (
          <div className="space-y-2">
            <label className="block text-[11px] font-medium text-fg-dim uppercase tracking-wider">
              {t('tfaCodeLabel')}
            </label>
            <input
              type="text"
              maxLength={6}
              value={tfaCode}
              onChange={(e) => setTfaCode(e.target.value.replace(/\D/g, ''))}
              placeholder={tAuth('code6Placeholder')}
              className="w-full h-[42px] px-[13px] text-center font-mono tracking-[0.2em] bg-surface-1 border border-line-subtle rounded-[7px] text-fg-secondary placeholder-fg-subtle focus:outline-none focus:border-line-focus focus:bg-surface-3 transition-colors"
            />
          </div>
        )}

        <div className="space-y-3 mt-6">
          <AuthSubmit disabled={loading} onClick={onSave}>
            {loading ? tCommon('updating') : t('changeEmailButton')}
          </AuthSubmit>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="w-full h-[42px] bg-surface-card hover:bg-surface-highest disabled:opacity-50 text-foreground font-semibold rounded-[7px] transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            {tCommon('cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}
