'use client';

import React, { useState } from 'react';
import { Info } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { DiscordIcon, SafeImage, SecretInput } from '@/components/ui';
import { useToast } from '@/components/ui/ToastProvider';
import { ActionButton, FieldLabel, FieldInput, FieldHint, SectionHeading } from '../EarnUI';
import { useOAuthCallbackUrl } from '@/components/admin/settings/OAuthRedirectField';
import type { DiscordAuthFallback, DiscordEarnSettings } from '@/hooks/admin/earn/useAdminEarn';
import { useTranslations } from 'next-intl';

export interface DiscordConfigDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  isNew?: boolean;
  initialServer: DiscordEarnSettings;
  fallback?: DiscordAuthFallback;
  saving: boolean;
  onSaveServer: (server: DiscordEarnSettings) => Promise<void>;
}

export function DiscordConfigDrawer({
  isOpen,
  onClose,
  isNew = false,
  initialServer,
  fallback,
  saving,
  onSaveServer,
}: DiscordConfigDrawerProps) {
  const { showSuccess, showError } = useToast();
  const t = useTranslations('admin.earn');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const tSettings = useTranslations('AdminSettings');
  const discordCallbackUrl = useOAuthCallbackUrl('discord');
  const [draft, setDraft] = useState<DiscordEarnSettings>(() => ({ ...initialServer }));
  const [useCustomToken, setUseCustomToken] = useState(
    () => Boolean(initialServer.botTokenConfigured || !fallback?.hasBotToken)
  );
  const [prevOpen, setPrevOpen] = useState(isOpen);

  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen);
    if (isOpen) {
      setDraft({ ...initialServer });
      setUseCustomToken(Boolean(initialServer.botTokenConfigured || !fallback?.hasBotToken));
    }
  }

  const setField = <K extends keyof DiscordEarnSettings>(key: K, value: DiscordEarnSettings[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleError = (e: unknown) => {
    const errKey = e instanceof Error ? e.message : String(e || '');
    showError(tErrorBackend.has(errKey) ? tErrorBackend(errKey) : (errKey || tCommon('error')));
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={isNew ? t('discord.addTitle') : t('discord.configureTitle')}
      subtitle={isNew ? t('discord.addSubtitle') : t('discord.configureSubtitle')}
      icon={
        draft.iconUrl ? (
          <SafeImage
            src={draft.iconUrl}
            alt={draft.name || t('discord.name')}
            className="h-6 w-6 rounded-full object-cover"
            fallback={<DiscordIcon size={20} className="text-[#5865F2]" />}
          />
        ) : (
          <DiscordIcon size={20} className="text-[#5865F2]" />
        )
      }
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {draft.enabled ? (
            <>
              <ActionButton
                onClick={async () => {
                  await onSaveServer({ ...draft, enabled: false });
                }}
                loading={saving}
                label={tCommon('disable')}
                variant="danger"
                onSuccess={() => {
                  showSuccess(t('discord.success.disabled'));
                  onClose();
                }}
                onError={handleError}
              />
              <ActionButton
                onClick={async () => {
                  await onSaveServer(draft);
                }}
                loading={saving}
                label={tCommon('saveChanges')}
                onSuccess={() => {
                  showSuccess(t('discord.success.saved'));
                  onClose();
                }}
                onError={handleError}
              />
            </>
          ) : (
            <ActionButton
              onClick={async () => {
                await onSaveServer({ ...draft, enabled: true });
              }}
              loading={saving}
              label={isNew ? t('discord.addServer') : tCommon('enableMethod')}
              onSuccess={() => {
                showSuccess(t('discord.success.enabled'));
                onClose();
              }}
              onError={handleError}
            />
          )}
        </div>
      }
    >
      <div className="space-y-6">
        <section>
          <SectionHeading>{t('discord.sectionBasic')}</SectionHeading>
          <div className="space-y-4">
            <div>
              <FieldLabel>{t('discord.serverName')}</FieldLabel>
              <FieldInput
                value={draft.name}
                onChange={(v) => setField('name', v)}
                disabled={saving}
                placeholder={t('discord.serverNamePlaceholder')}
              />
              <FieldHint>{t('discord.serverNameHint')}</FieldHint>
            </div>
            <div>
              <FieldLabel>{t('discord.rewardCoins')}</FieldLabel>
              <FieldInput
                type="number"
                min="0"
                step="1"
                value={draft.coins ?? 0}
                onChange={(v) => setField('coins', Number(v))}
                disabled={saving}
              />
            </div>
          </div>
        </section>

        <hr className="border-foreground/[0.06]" />

        <section>
          <SectionHeading>{t('discord.sectionConnection')}</SectionHeading>
          <div className="space-y-4">
            <div>
              <FieldLabel>
                {t('discord.inviteUrl')} <span className="text-[#FF5722]">*</span>
              </FieldLabel>
              <FieldInput
                value={draft.inviteUrl ?? ''}
                onChange={(v) => setField('inviteUrl', v)}
                disabled={saving}
                placeholder={t('discord.inviteUrlPlaceholder')}
              />
              <FieldHint>{t('discord.inviteUrlHint')}</FieldHint>
            </div>

            <div>
              <FieldLabel>{t('discord.guildId')}</FieldLabel>
              <FieldInput
                value={draft.guildId ?? ''}
                onChange={(v) => setField('guildId', v)}
                disabled={saving}
                placeholder={fallback?.guildId || t('discord.guildIdPlaceholder')}
              />
              <FieldHint>
                {fallback?.guildId
                  ? t('discord.guildIdFallbackHint', { guildId: fallback.guildId })
                  : t('discord.guildIdHint')}
              </FieldHint>
            </div>

            <div>
              <FieldLabel>
                {t('discord.botToken')}
                {!fallback?.hasBotToken && <span className="text-[#FF5722]"> *</span>}
              </FieldLabel>
              {fallback?.hasBotToken && !draft.botTokenConfigured && !useCustomToken ? (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-3 py-1">
                  <span className="text-xs text-fg-dim">{t('discord.usingAuthBotToken')}</span>
                  <button
                    type="button"
                    onClick={() => setUseCustomToken(true)}
                    className="self-start sm:self-auto text-xs font-medium text-[#FF5722] hover:text-[#ff6939] transition-colors shrink-0 whitespace-nowrap"
                  >
                    {t('discord.useCustomBotToken')}
                  </button>
                </div>
              ) : (
                <>
                  <SecretInput
                    value={draft.botToken}
                    configured={Boolean(draft.botTokenConfigured)}
                    onChange={(v) => setField('botToken', v)}
                    disabled={saving}
                    placeholder={t('discord.botTokenPlaceholder')}
                  />
                  {!draft.botTokenConfigured && (
                    <FieldHint>
                      {fallback?.hasBotToken
                        ? t('discord.botTokenFallbackHint')
                        : t('discord.botTokenRequiredHint')}
                    </FieldHint>
                  )}
                </>
              )}
            </div>
          </div>
        </section>

        {fallback && !fallback.oauthEnabled && (
          <p className="border-s-2 border-amber-500/60 ps-3 py-0.5 text-xs text-amber-600 dark:text-amber-400/90 leading-relaxed">
            {t('discord.oauthWarning')}{' '}
            <code className="bg-surface px-1 py-0.5 rounded text-fg-secondary font-mono break-all select-all">{discordCallbackUrl}</code>
          </p>
        )}

        <div className="pt-6 border-t border-foreground/[0.06]">
          <div className="flex items-center gap-2 mb-3">
            <Info size={16} className="text-foreground" />
            <h4 className="text-sm font-semibold text-foreground">{tSettings('setupInstructions')}</h4>
          </div>
          <ul className="space-y-2 text-xs text-fg-dim leading-relaxed">
            <li>• {t('discord.guideStep1')}</li>
            <li>• {t('discord.guideStep2')}</li>
            <li>• {t('discord.guideStep3')}{' '}
              <a href="https://discord.com/developers/applications" target="_blank" rel="noopener noreferrer" className="text-[#FF5722] hover:underline">
                {tSettings('discordDeveloperPortal')}
              </a>
            </li>
            <li>• {t('discord.guideStep4')} <code className="bg-surface px-1.5 py-0.5 rounded text-fg-secondary font-mono break-all select-all">{discordCallbackUrl}</code></li>
          </ul>
        </div>
      </div>
    </Drawer>
  );
}
