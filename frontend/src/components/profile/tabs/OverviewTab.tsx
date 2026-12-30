import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { User, Mail, ShieldCheck, AlertCircle } from "lucide-react";
import { InfoRow } from '../ui/InfoRow';
import { UserAvatar } from '@/components/ui';
import { ProfileFormData } from '@/hooks/profile';
import { AvatarUploadDrawer } from '../drawers/AvatarUploadDrawer';
import { OverviewSkeleton } from '@/components/skeletons/profile';

export type ProfileDraft = string | { first?: string; last?: string } | null;

export interface OverviewProps {
  form: ProfileFormData;
  setForm: React.Dispatch<React.SetStateAction<ProfileFormData>>;
  editing: string | null;
  draft: ProfileDraft;
  loading?: boolean;
  onEdit: (field: "username" | "name" | "email") => void;
  onDraft: (draft: ProfileDraft) => void;
  onSave: () => Promise<boolean | void> | boolean | void;
  onCancel: () => void;
  onUploadAvatar: (file: File) => Promise<void>;
  onSyncOAuthAvatar: (provider: 'discord' | 'google') => Promise<void>;
  onResetAvatar: () => Promise<void>;
  onChangeEmail: () => void;
}

export function Overview({
  form,
  editing,
  draft,
  loading = false,
  onEdit,
  onDraft,
  onSave,
  onCancel,
  onUploadAvatar,
  onSyncOAuthAvatar,
  onResetAvatar,
  onChangeEmail,
}: OverviewProps) {
  const t = useTranslations('Profile');
  const [showUploadDrawer, setShowUploadDrawer] = useState(false);

  const nameDraftObj = typeof draft === 'object' && draft !== null ? draft : null;

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-4 sm:mb-5">
          <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('overview')}</h3>
          <p className="mt-1.5 text-sm text-fg-dim">{t('overviewDesc')}</p>
        </div>

        {loading ? (
          <OverviewSkeleton />
        ) : (
          <div className="divide-y divide-foreground/[0.06]">
          <InfoRow
            icon={
              <button
                type="button"
                onClick={() => setShowUploadDrawer(true)}
                aria-label={t('updateAvatar')}
                className="inline-flex shrink-0 rounded-full transition-transform duration-150 hover:scale-105 active:scale-95"
              >
                <UserAvatar
                  src={form.profilePicture}
                  username={form.firstName || form.username}
                  email={form.email}
                  size={36}
                  rounded="full"
                  className="w-9 h-9"
                />
              </button>
            }
            label={t('avatar')}
            description={t('avatarDesc')}
            editing={false}
            field="avatar"
            onEdit={() => setShowUploadDrawer(true)}
          />
          <InfoRow
            icon={<User size={16} />}
            label={t('username')}
            description={t('usernameDesc')}
            value={form.username || t('notSet')}
            editing={editing === "username"}
            draft={draft}
            field="username"
            onEdit={() => onEdit("username")}
            onDraft={onDraft}
            onSave={onSave}
            onCancel={onCancel}
          />
          <InfoRow
            icon={<User size={16} />}
            label={t('fullName')}
            description={t('fullNameDesc')}
            value={`${form.firstName || ''} ${form.lastName || ''}`.trim() || t('notSet')}
            editing={editing === "name"}
            field="name"
            draft={draft}
            customEdit={
              <div className="flex flex-col sm:flex-row w-full gap-2">
                <input
                  autoFocus
                  value={nameDraftObj?.first || ''}
                  onChange={(e) => onDraft({ ...nameDraftObj, first: e.target.value })}
                  placeholder={t('firstName')}
                  className="h-9 w-full rounded-lg border border-[#FF5722]/50 bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:ring-1 focus:ring-[#FF5722]/50 transition-all"
                />
                <input
                  value={nameDraftObj?.last || ''}
                  onChange={(e) => onDraft({ ...nameDraftObj, last: e.target.value })}
                  placeholder={t('lastName')}
                  className="h-9 w-full rounded-lg border border-[#FF5722]/50 bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:ring-1 focus:ring-[#FF5722]/50 transition-all"
                />
              </div>
            }
            onEdit={() => onEdit("name")}
            onSave={onSave}
            onCancel={onCancel}
          />
          <InfoRow
            icon={<Mail size={16} />}
            label={t('emailAddress')}
            description={t('emailAddressDesc')}
            value={form.email || t('notSet')}
            onEdit={onChangeEmail}
            status={form.emailVerified ? (
              <span title={t('emailVerifiedDesc')} className="inline-flex shrink-0">
                <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400" />
              </span>
            ) : (form.emailVerification !== false ? (
              <span title={t('emailUnverifiedDesc')} className="inline-flex shrink-0">
                <AlertCircle size={16} className="text-[#FF5722]" />
              </span>
            ) : undefined)}
          />
        </div>
      )}
      </section>

      <AvatarUploadDrawer
        isOpen={showUploadDrawer}
        onClose={() => setShowUploadDrawer(false)}
        currentAvatar={form.profilePicture}
        hasDiscord={Boolean(form.oauthProviders?.discord)}
        hasGoogle={Boolean(form.oauthProviders?.google)}
        onUpload={onUploadAvatar}
        onSyncOAuth={onSyncOAuthAvatar}
        onResetGravatar={onResetAvatar}
      />
    </div>
  );
}
