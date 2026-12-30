'use client';

import React from 'react';
import {
  Overview,
  Security,
  LinkedAccountsTab,
  ActiveSessions,
  ActivityLogSection,
  InvoicesTab,
  ProfileSection,
} from '@/components/profile';
import type { ProfileFormData, SessionItem } from '@/hooks/profile/useProfile.types';
import type { ProfileDraft } from '@/app/[locale]/profile/page';

interface ProfileSectionContentProps {
  section: ProfileSection;
  form: ProfileFormData;
  setForm: React.Dispatch<React.SetStateAction<ProfileFormData>>;
  editing: string | null;
  draft: ProfileDraft;
  loading: boolean;
  tfaLoading: boolean;
  resendRateLimit: number;
  sessions: SessionItem[];
  sessionsLoading: boolean;
  onEdit: (field: 'username' | 'name' | 'email') => void;
  onCancel: () => void;
  onSave: () => Promise<boolean>;
  onDraft: React.Dispatch<React.SetStateAction<ProfileDraft>>;
  onUploadAvatar: (file: File) => Promise<void>;
  onSyncOAuthAvatar: (provider: 'discord' | 'google') => Promise<void>;
  onResetAvatar: () => Promise<void>;
  onChangeEmail: () => void;
  onChangePassword: () => void;
  onSetup2FA: () => void;
  onDisable2FA: () => void;
  onVerifyEmail: () => void;
  onRevokeSession: (id: string) => void;
}

export function ProfileSectionContent({
  section,
  form,
  setForm,
  editing,
  draft,
  loading,
  tfaLoading,
  resendRateLimit,
  sessions,
  sessionsLoading,
  onEdit,
  onCancel,
  onSave,
  onDraft,
  onUploadAvatar,
  onSyncOAuthAvatar,
  onResetAvatar,
  onChangeEmail,
  onChangePassword,
  onSetup2FA,
  onDisable2FA,
  onVerifyEmail,
  onRevokeSession,
}: ProfileSectionContentProps) {
  return (
    <div className="flex-1 min-w-0 w-full">
      <div key={section} className="animate-tab-enter">
        {section === 'overview' && (
          <Overview
            form={form}
            editing={editing}
            draft={draft}
            loading={loading}
            onEdit={onEdit}
            onCancel={onCancel}
            onSave={onSave}
            onDraft={onDraft}
            onUploadAvatar={onUploadAvatar}
            onSyncOAuthAvatar={onSyncOAuthAvatar}
            onResetAvatar={onResetAvatar}
            onChangeEmail={onChangeEmail}
            setForm={setForm}
          />
        )}
        {section === 'security' && (
          <Security
            emailVerified={form.emailVerified}
            emailVerification={form.emailVerification}
            loginMethod={form.loginMethod}
            hasPassword={form.hasPassword}
            tfaEnabled={form.tfaEnabled}
            tfaLoading={tfaLoading}
            loading={loading}
            emailRateLimit={resendRateLimit}
            onChangePassword={onChangePassword}
            onSetup2FA={onSetup2FA}
            onDisable2FA={onDisable2FA}
            onVerifyEmail={onVerifyEmail}
          />
        )}
        {section === 'linked' && <LinkedAccountsTab form={form} setForm={setForm} />}
        {section === 'sessions' && (
          <ActiveSessions sessions={sessions} loading={sessionsLoading} onRevoke={onRevokeSession} />
        )}
        {section === 'activity' && <ActivityLogSection />}
        {section === 'invoices' && <InvoicesTab />}
      </div>
    </div>
  );
}
