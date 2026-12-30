'use client';

import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { LinkvertiseIcon, DiscordIcon, SafeImage } from '@/components/ui';
import { EmptyState } from '@/components/ui/EmptyState';
import { DeleteDrawer } from '@/components/ui/DeleteDrawer';
import { useToast } from '@/components/ui/ToastProvider';
import { useFormatter, useTranslations } from 'next-intl';
import type { AdminEarnSettings, DiscordEarnSettings } from '@/hooks/admin/earn/useAdminEarn';
import { EarnMethodRow } from './EarnMethodRow';
import { LinkvertiseConfigDrawer, DiscordConfigDrawer } from './drawers';
import { useOAuthCallbackUrl } from '@/components/admin/settings/OAuthRedirectField';

const EMPTY_DISCORD_SERVER: DiscordEarnSettings = {
  name: '',
  enabled: false,
  coins: 25,
  inviteUrl: '',
  guildId: '',
};

export interface AdminEarnContentProps {
  form: AdminEarnSettings;
  saving: boolean;
  onChange: (path: string, value: unknown) => void;
  onSaveLinkvertise: (override?: { enabled: boolean }) => Promise<void>;
  onSaveDiscordServers: (servers: DiscordEarnSettings[]) => Promise<void>;
}

export function AdminEarnContent({
  form,
  saving,
  onChange,
  onSaveLinkvertise,
  onSaveDiscordServers,
}: AdminEarnContentProps) {
  const t = useTranslations('admin.earn');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const format = useFormatter();
  const { showSuccess, showError } = useToast();
  const discordCallbackUrl = useOAuthCallbackUrl('discord');

  const [editingLv, setEditingLv] = useState(false);
  const [discordDrawer, setDiscordDrawer] = useState<{ open: boolean; mode: 'new' | 'edit'; index: number; server: DiscordEarnSettings }>({
    open: false,
    mode: 'new',
    index: -1,
    server: { ...EMPTY_DISCORD_SERVER },
  });
  const [deletingServer, setDeletingServer] = useState<{ index: number; name: string } | null>(null);

  const cols = 'lg:grid-cols-[1.6fr_2fr_110px_110px_110px_90px]';
  const discordCols = 'lg:grid-cols-[1.6fr_2.2fr_110px_110px_90px]';
  const discordServers = form.discordServers || [];

  const handleSaveServer = async (draft: DiscordEarnSettings) => {
    const cleanDraft: DiscordEarnSettings = { ...draft };
    if (cleanDraft.botToken === undefined) delete cleanDraft.botToken;
    const nextList = [...discordServers];
    if (discordDrawer.mode === 'edit') {
      nextList[discordDrawer.index] = cleanDraft;
    } else {
      nextList.push(cleanDraft);
    }
    await onSaveDiscordServers(nextList);
  };

  const handleConfirmDelete = async () => {
    if (!deletingServer) return;
    try {
      const nextList = discordServers.filter((_, i) => i !== deletingServer.index);
      await onSaveDiscordServers(nextList);
      showSuccess(t('discord.success.deleted'));
      setDeletingServer(null);
    } catch (e: unknown) {
      const errKey = e instanceof Error ? e.message : String(e || '');
      showError(tErrorBackend.has(errKey) ? tErrorBackend(errKey) : (errKey || tCommon('error')));
    }
  };

  return (
    <div className="space-y-8 sm:space-y-10 animate-in fade-in duration-200">
      <section>
        <div className="mb-3 sm:mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">{t('tasksTitle')}</h2>
            <p className="mt-1 text-xs text-fg-dim">{t('tasksSubtitle')}</p>
          </div>
        </div>

        {form.linkvertise?.enabled && !form.linkvertise?.antiBypassTokenConfigured && (
          <p className="mb-4 border-s-2 border-amber-500/60 ps-3 py-0.5 text-xs text-amber-600 dark:text-amber-400/90 leading-relaxed">
            {t('linkvertise.tokenMissingWarning')}
          </p>
        )}

        <div className="w-full">
          <div className={`hidden gap-4 lg:grid ${cols} border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-fg-faint`}>
            <span>{t('table.method')}</span>
            <span>{t('table.description')}</span>
            <span>{t('table.reward')}</span>
            <span>{t('table.dailyLimit')}</span>
            <span>{t('table.status')}</span>
            <span className="text-end">{t('table.actions')}</span>
          </div>

          <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
            <EarnMethodRow
              methodName={t('linkvertise.name')}
              methodSubtitle={t('linkvertise.subtitle')}
              icon={<LinkvertiseIcon size={24} />}
              description={t('linkvertise.description')}
              rewardStr={`${format.number(form.linkvertise?.coins || 0)} ${tCommon('coins')}`}
              limitStr={`${format.number(form.linkvertise?.maxClaimsPerDay || 0)} ${tCommon('claims')}`}
              enabled={form.linkvertise?.enabled || false}
              cols={cols}
              onEdit={() => setEditingLv(true)}
            />
          </div>
        </div>
      </section>

      <section>
        <div className="mb-3 sm:mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground">{t('discordSectionTitle')}</h2>
            <p className="mt-1 text-xs text-fg-dim">{t('discordSectionSubtitle')}</p>
          </div>
          <button
            type="button"
            onClick={() => setDiscordDrawer({ open: true, mode: 'new', index: -1, server: { ...EMPTY_DISCORD_SERVER } })}
            disabled={saving}
            className="self-start sm:self-auto inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors bg-[#FF5722] text-white hover:bg-[#ff6939] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus size={13} />
            {t('discord.addServer')}
          </button>
        </div>

        {form.discordAuthFallback && !form.discordAuthFallback.oauthEnabled && (
          <p className="mb-4 border-s-2 border-amber-500/60 ps-3 py-0.5 text-xs text-amber-600 dark:text-amber-400/90 leading-relaxed">
            {t('discord.oauthWarning')}{' '}
            <code className="bg-surface px-1 py-0.5 rounded text-fg-secondary font-mono break-all select-all">{discordCallbackUrl}</code>
          </p>
        )}

        {discordServers.length === 0 ? (
          <EmptyState
            icon={DiscordIcon}
            title={t('emptyDiscordTitle')}
            description={t('emptyDiscordDesc')}
          />
        ) : (
          <div className="w-full">
            <div className={`hidden gap-4 lg:grid ${discordCols} border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-fg-faint`}>
              <span>{t('table.server')}</span>
              <span>{t('table.inviteLink')}</span>
              <span>{t('table.reward')}</span>
              <span>{t('table.status')}</span>
              <span className="text-end">{t('table.actions')}</span>
            </div>

            <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
              {discordServers.map((srv, idx) => (
                <EarnMethodRow
                  key={srv.id || `new-${idx}`}
                  methodName={srv.name || t('discord.name')}
                  methodSubtitle={srv.guildId || t('discord.subtitle')}
                  methodLabel={t('table.server')}
                  icon={
                    srv.iconUrl ? (
                      <SafeImage
                        src={srv.iconUrl}
                        alt={srv.name || t('discord.name')}
                        className="h-7 w-7 rounded-full object-cover"
                        fallback={<DiscordIcon size={26} className="text-[#5865F2]" />}
                      />
                    ) : (
                      <DiscordIcon size={26} className="text-[#5865F2]" />
                    )
                  }
                  description={srv.inviteUrl || t('discord.description')}
                  rewardStr={`${format.number(srv.coins || 0)} ${tCommon('coins')}`}
                  enabled={Boolean(srv.enabled)}
                  cols={discordCols}
                  onEdit={() => setDiscordDrawer({ open: true, mode: 'edit', index: idx, server: { ...srv } })}
                  onDelete={() => setDeletingServer({ index: idx, name: srv.name || t('discord.name') })}
                />
              ))}
            </div>
          </div>
        )}
      </section>

      <LinkvertiseConfigDrawer
        isOpen={editingLv}
        onClose={() => setEditingLv(false)}
        form={form}
        saving={saving}
        onChange={onChange}
        onSaveLinkvertise={onSaveLinkvertise}
      />

      <DiscordConfigDrawer
        isOpen={discordDrawer.open}
        onClose={() => setDiscordDrawer((prev) => ({ ...prev, open: false }))}
        isNew={discordDrawer.mode === 'new'}
        initialServer={discordDrawer.server}
        fallback={form.discordAuthFallback}
        saving={saving}
        onSaveServer={handleSaveServer}
      />

      <DeleteDrawer
        isOpen={Boolean(deletingServer)}
        onClose={() => setDeletingServer(null)}
        onConfirm={handleConfirmDelete}
        entityType={t('discord.name')}
        entityName={deletingServer?.name || ''}
        icon={<DiscordIcon size={28} className="text-[#5865F2]" />}
        warningPoints={[t('discord.deleteDescription')]}
        requireConfirmText={false}
      />
    </div>
  );
}
