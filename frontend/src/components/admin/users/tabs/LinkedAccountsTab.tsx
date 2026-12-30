'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, Unlink } from 'lucide-react';
import { DiscordIcon, GoogleIcon, StatusIndicator, RowActionButton, DeleteDrawer } from '@/components/ui';
import { useToast } from '@/components/ui/ToastProvider';
import { useAdminUserSecurity } from '@/hooks/admin/users/useAdminUserSecurity';
import type { UserFormData } from '@/hooks/admin/users/types';

type ProviderKey = 'discord' | 'google';

interface LinkedProviderInfo {
  id?: string;
  username?: string;
  email?: string;
  name?: string;
}

interface LinkedAccountsTabProps {
  userId: string;
  user: UserFormData;
  onRefresh: () => Promise<void> | void;
  readOnly?: boolean;
}

export function LinkedAccountsTab({ userId, user, onRefresh, readOnly = false }: LinkedAccountsTabProps) {
  const t = useTranslations('admin.users');
  const tBackend = useTranslations('BackendErrors');
  const { showSuccess, showError } = useToast();
  const { unlinkingProvider, unlinkOAuth } = useAdminUserSecurity(userId);
  const [confirmUnlink, setConfirmUnlink] = useState<ProviderKey | null>(null);

  const oauthProviders = (user.oauthProviders || {}) as Record<string, LinkedProviderInfo | undefined>;
  const discord = oauthProviders.discord || null;
  const google = oauthProviders.google || null;

  const handleConfirmUnlink = async () => {
    if (!confirmUnlink) return;
    const provider = confirmUnlink;
    const res = await unlinkOAuth(provider);
    if (res.success) {
      showSuccess(t('oauthUnlinkedSuccess', { provider: provider === 'discord' ? 'Discord' : 'Google' }));
      setConfirmUnlink(null);
      await onRefresh();
    } else {
      const err = res.error || 'ERR_OAUTH_UNLINK_FAILED';
      showError(tBackend.has(err) ? tBackend(err) : err);
    }
  };

  const providers: Array<{
    key: ProviderKey;
    label: string;
    icon: React.ReactNode;
    info: LinkedProviderInfo | null;
    identity: string;
  }> = [
    {
      key: 'discord',
      label: 'Discord',
      icon: <DiscordIcon size={18} className="text-[#5865F2]" />,
      info: discord,
      identity: discord?.id
        ? [discord.username ? `@${discord.username}` : null, discord.id].filter(Boolean).join(' • ')
        : '',
    },
    {
      key: 'google',
      label: 'Google',
      icon: <GoogleIcon size={17} className="text-foreground/80" />,
      info: google,
      identity: google?.id
        ? [google.email || google.name || null, google.id].filter(Boolean).join(' • ')
        : '',
    },
  ];

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-4 sm:mb-5">
          <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('linkedAccounts')}</h3>
          <p className="mt-1.5 text-sm text-fg-dim">{t('linkedAccountsDesc')}</p>
        </div>

        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
          {providers.map(({ key, label, icon, info, identity }) => {
            const linked = Boolean(info?.id);
            const busy = unlinkingProvider === key;
            return (
              <div key={key} className="px-4 sm:px-5 py-4 transition hover:bg-foreground/[0.02]">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center">{icon}</div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-fg-secondary">{label}</p>
                        <StatusIndicator
                          status={linked ? 'active' : 'inactive'}
                          label={linked ? t('connected') : t('notConnected')}
                          size="sm"
                        />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-fg-dim font-mono">
                        {linked ? identity : t('providerNotLinked')}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 justify-end">
                    <RowActionButton
                      variant={linked && !readOnly ? 'danger' : 'default'}
                      onClick={() => setConfirmUnlink(key)}
                      disabled={readOnly || !linked || busy}
                      title={linked ? t('unlinkProvider', { provider: label }) : t('providerNotLinked')}
                    >
                      {busy ? <Loader2 size={15} className="animate-spin text-red-600 dark:text-red-400" /> : <Unlink size={15} />}
                    </RowActionButton>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <DeleteDrawer
        isOpen={Boolean(confirmUnlink)}
        onClose={() => setConfirmUnlink(null)}
        onConfirm={handleConfirmUnlink}
        entityType={t('linkedAccountEntity')}
        entityName={confirmUnlink === 'discord' ? 'Discord' : 'Google'}
        entitySubText={user.email ? `${user.username || ''} • ${user.email}`.replace(/^ • /, '') : undefined}
        icon={
          confirmUnlink === 'discord'
            ? <DiscordIcon size={26} className="text-[#5865F2]" />
            : <GoogleIcon size={24} className="text-foreground/80" />
        }
        warningPoints={[
          t('unlinkOAuthWarning1', { provider: confirmUnlink === 'discord' ? 'Discord' : 'Google' }),
          t('unlinkOAuthWarning2'),
        ]}
        requireConfirmText={false}
      />
    </div>
  );
}

export default LinkedAccountsTab;
