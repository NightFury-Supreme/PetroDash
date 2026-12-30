'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link2, Unlink, Loader2 } from 'lucide-react';
import { DiscordIcon, GoogleIcon, StatusIndicator, DeleteDrawer } from '@/components/ui';
import { LegalAgreementNotice } from '@/components/legal';
import { useToast } from '@/components/ui/ToastProvider';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { createApiUrl } from '@/utils/api/createApiUrl';
import { fetchAppConfig, getCachedAppConfigSync } from '@/utils/configCache';
import { updateCachedUser } from '@/utils/userCache';
import type { ProfileFormData } from '@/hooks/profile';

type ProviderKey = 'discord' | 'google';

interface LinkedProviderInfo {
  id?: string;
  username?: string;
  email?: string;
  name?: string;
}

interface LinkedAccountsTabProps {
  form: ProfileFormData;
  setForm: React.Dispatch<React.SetStateAction<ProfileFormData>>;
}

export function LinkedAccountsTab({ form, setForm }: LinkedAccountsTabProps) {
  const t = useTranslations('Profile');
  const tBackend = useTranslations('BackendErrors');
  const { showSuccess, showError } = useToast();

  const [enabledMap, setEnabledMap] = useState<Record<ProviderKey, boolean>>(() => {
    const cfg = getCachedAppConfigSync();
    return {
      discord: Boolean(cfg.auth?.discord?.enabled),
      google: Boolean(cfg.auth?.google?.enabled),
    };
  });
  const [linking, setLinking] = useState<ProviderKey | null>(null);
  const [unlinking, setUnlinking] = useState<ProviderKey | null>(null);
  const [confirmUnlink, setConfirmUnlink] = useState<ProviderKey | null>(null);

  useEffect(() => {
    let active = true;
    void fetchAppConfig().then((cfg) => {
      if (!active) return;
      setEnabledMap({
        discord: Boolean(cfg.auth?.discord?.enabled),
        google: Boolean(cfg.auth?.google?.enabled),
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const discord = (form.oauthProviders?.discord || null) as LinkedProviderInfo | null;
  const google = (form.oauthProviders?.google || null) as LinkedProviderInfo | null;
  const isLinked = (p: ProviderKey) => Boolean((p === 'discord' ? discord : google)?.id);
  const linkedCount = (isLinked('discord') ? 1 : 0) + (isLinked('google') ? 1 : 0);
  const hasPassword = Boolean(form.hasPassword || form.loginMethod === 'email');

  const canUnlink = (p: ProviderKey) => isLinked(p) && (hasPassword || linkedCount > 1);

  const handleLink = async (provider: ProviderKey) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return;
    setLinking(provider);
    try {
      const res = await fetchWithRetry(
        createApiUrl(`/api/oauth/${provider}/link`).toString(),
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ redirect: '/profile?tab=linked' }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const code = extractApiErrorCode(data, 'ERR_OAUTH_LINK_FAILED');
        throw new Error(tBackend.has(code) ? tBackend(code) : code);
      }
      if (typeof data?.url === 'string' && data.url.startsWith('/api/')) {
        window.location.assign(createApiUrl(data.url as `/api/${string}`).toString());
        return;
      }
      throw new Error(t('linked.startFailed'));
    } catch (err) {
      showError(err instanceof Error ? err.message : t('linked.startFailed'));
      setLinking(null);
    }
  };

  const handleConfirmUnlink = async () => {
    if (!confirmUnlink) return;
    const provider = confirmUnlink;
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return;
    setUnlinking(provider);
    try {
      const res = await fetchWithRetry(
        createApiUrl(`/api/oauth/${provider}/link`).toString(),
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const code = extractApiErrorCode(data, 'ERR_OAUTH_UNLINK_FAILED');
        throw new Error(tBackend.has(code) ? tBackend(code) : code);
      }
      const nextProviders = (data?.oauthProviders || {}) as Record<string, unknown>;
      const nextLoginMethod = typeof data?.loginMethod === 'string' ? data.loginMethod : form.loginMethod;
      const nextHasPassword = typeof data?.hasPassword === 'boolean' ? data.hasPassword : form.hasPassword;
      setForm((prev) => ({
        ...prev,
        oauthProviders: nextProviders,
        loginMethod: nextLoginMethod,
        hasPassword: nextHasPassword,
      }));
      updateCachedUser({ oauthProviders: nextProviders, loginMethod: nextLoginMethod, hasPassword: nextHasPassword });
      window.dispatchEvent(new CustomEvent('user:refresh'));
      showSuccess(t('linked.unlinkedSuccess', { provider: provider === 'discord' ? 'Discord' : 'Google' }));
      setConfirmUnlink(null);
    } catch (err) {
      showError(err instanceof Error ? err.message : t('linked.unlinkFailed'));
    } finally {
      setUnlinking(null);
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
      identity: discord?.username ? `@${discord.username}` : discord?.id || '',
    },
    {
      key: 'google',
      label: 'Google',
      icon: <GoogleIcon size={17} className="text-foreground/80" />,
      info: google,
      identity: google?.email || google?.name || google?.id || '',
    },
  ];

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-4 sm:mb-5">
          <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('linked.title')}</h3>
          <p className="mt-1.5 text-sm text-fg-dim">{t('linked.subtitle')}</p>
        </div>

        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
          {providers.map(({ key, label, icon, info, identity }) => {
            const linked = Boolean(info?.id);
            const enabled = enabledMap[key];
            const unlinkAllowed = canUnlink(key);
            const isBusy = linking === key || unlinking === key;

            return (
              <div key={key} className="px-4 sm:px-5 py-4 transition-colors duration-150 hover:bg-foreground/[0.02]">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center">{icon}</div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-fg-secondary">{label}</p>
                        <StatusIndicator
                          status={linked ? 'active' : 'neutral'}
                          label={linked ? t('linked.connected') : t('linked.notConnected')}
                          size="sm"
                        />
                      </div>
                      <p className={`mt-0.5 truncate text-xs text-fg-dim ${linked ? 'font-mono' : ''}`}>
                        {linked
                          ? identity
                          : enabled
                          ? t('linked.connectDesc', { provider: label })
                          : t('linked.providerDisabled', { provider: label })}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 justify-end">
                    {linked ? (
                      <button
                        type="button"
                        disabled={!unlinkAllowed || isBusy}
                        title={!unlinkAllowed ? t('linked.lastLoginMethodHint') : undefined}
                        onClick={() => setConfirmUnlink(key)}
                        className="inline-flex h-8 md:h-9 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-line bg-surface-5 px-3 md:px-4 text-xs font-medium text-red-600 dark:text-red-400 transition-all duration-150 active:scale-[0.98] hover:border-red-500/30 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {unlinking === key ? <Loader2 size={13} className="animate-spin" /> : <Unlink size={13} />}
                        {t('linked.unlink')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!enabled || isBusy}
                        onClick={() => void handleLink(key)}
                        className="inline-flex h-8 md:h-9 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-line bg-surface-5 px-3 md:px-4 text-xs font-medium text-fg-secondary transition-all duration-150 active:scale-[0.98] hover:bg-surface-card disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {linking === key ? <Loader2 size={13} className="animate-spin" /> : <Link2 size={13} />}
                        {linking === key ? t('linked.connecting') : t('linked.connect')}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {!hasPassword && linkedCount === 1 && (
          <p className="mt-4 mx-4 sm:mx-5 border-s-2 border-foreground/20 ps-3 py-0.5 text-xs text-fg-dim leading-relaxed">
            {t('linked.lastLoginMethodHint')}
          </p>
        )}
        <LegalAgreementNotice action="linkAccount" className="mt-4 px-4 sm:px-5" />
      </section>

      <DeleteDrawer
        isOpen={Boolean(confirmUnlink)}
        onClose={() => setConfirmUnlink(null)}
        onConfirm={handleConfirmUnlink}
        entityType={t('linked.entityType')}
        entityName={confirmUnlink === 'discord' ? 'Discord' : 'Google'}
        icon={
          confirmUnlink === 'discord'
            ? <DiscordIcon size={24} />
            : <GoogleIcon size={22} />
        }
        warningPoints={[
          t('linked.unlinkWarning1', { provider: confirmUnlink === 'discord' ? 'Discord' : 'Google' }),
          t('linked.unlinkWarning2'),
        ]}
        requireConfirmText={false}
      />
    </div>
  );
}
