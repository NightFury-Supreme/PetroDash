'use client';

import React from 'react';
import { Info } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { LinkvertiseIcon, SecretInput } from '@/components/ui';
import { useToast } from '@/components/ui/ToastProvider';
import { ActionButton, FieldLabel, FieldInput, FieldHint, SectionHeading } from '../EarnUI';
import { useOAuthBaseUrl } from '@/components/admin/settings/OAuthRedirectField';
import type { AdminEarnSettings } from '@/hooks/admin/earn/useAdminEarn';
import { useTranslations } from 'next-intl';

export interface LinkvertiseConfigDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  form: AdminEarnSettings;
  saving: boolean;
  onChange: (path: string, value: string | number | boolean | undefined) => void;
  onSaveLinkvertise: (override?: { enabled: boolean }) => Promise<void>;
}

export function LinkvertiseConfigDrawer({
  isOpen,
  onClose,
  form,
  saving,
  onChange,
  onSaveLinkvertise,
}: LinkvertiseConfigDrawerProps) {
  const sf = (path: string, value: string | number | boolean | undefined) => onChange(path, value);
  const { showSuccess, showError } = useToast();
  const t = useTranslations('admin.earn');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const tSettings = useTranslations('AdminSettings');
  const oauthBase = useOAuthBaseUrl();
  const returnUrl = oauthBase ? `${oauthBase}/earn` : '/earn';

  const handleError = (e: unknown) => {
    const errKey = e instanceof Error ? e.message : String(e || '');
    showError(tErrorBackend.has(errKey) ? tErrorBackend(errKey) : (errKey || tCommon('error')));
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t('linkvertise.configureTitle')}
      subtitle={t('linkvertise.configureSubtitle')}
      icon={<LinkvertiseIcon size={20} />}
      footer={
        <div className="flex items-center justify-between w-full">
          {form.linkvertise.enabled ? (
            <>
              <ActionButton
                onClick={async () => {
                  await onSaveLinkvertise({ enabled: false });
                }}
                loading={saving}
                label={tCommon('disable')}
                variant="danger"
                onSuccess={() => {
                  showSuccess(t('linkvertise.success.disabled'));
                  onClose();
                }}
                onError={handleError}
              />
              <ActionButton
                onClick={async () => {
                  await onSaveLinkvertise();
                }}
                loading={saving}
                label={tCommon('saveChanges')}
                onSuccess={() => {
                  showSuccess(t('linkvertise.success.saved'));
                  onClose();
                }}
                onError={handleError}
              />
            </>
          ) : (
            <div className="flex items-center justify-end w-full gap-2">
              <ActionButton
                onClick={async () => {
                  await onSaveLinkvertise({ enabled: true });
                }}
                loading={saving}
                label={tCommon('enableMethod')}
                onSuccess={() => {
                  showSuccess(t('linkvertise.success.enabled'));
                  onClose();
                }}
                onError={handleError}
              />
            </div>
          )}
        </div>
      }
    >
      <div className="space-y-6">
        <section>
          <SectionHeading>{t('linkvertise.sectionRewards')}</SectionHeading>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel>{t('linkvertise.coinsPerClaim')}</FieldLabel>
              <FieldInput
                type="number"
                min="0"
                step="1"
                value={form.linkvertise.coins ?? 0}
                onChange={(v) => sf('linkvertise.coins', Number(v))}
                disabled={saving}
              />
            </div>
            <div>
              <FieldLabel>{t('linkvertise.maxClaimsPerDay')}</FieldLabel>
              <FieldInput
                type="number"
                min="0"
                step="1"
                value={form.linkvertise.maxClaimsPerDay ?? 0}
                onChange={(v) => sf('linkvertise.maxClaimsPerDay', Number(v))}
                disabled={saving}
              />
            </div>
            <div>
              <FieldLabel>{t('linkvertise.cooldownSeconds')}</FieldLabel>
              <FieldInput
                type="number"
                min="0"
                step="1"
                value={form.linkvertise.cooldownSeconds ?? 0}
                onChange={(v) => sf('linkvertise.cooldownSeconds', Number(v))}
                disabled={saving}
              />
            </div>
            <div>
              <FieldLabel>{t('linkvertise.waitTimeSeconds')}</FieldLabel>
              <FieldInput
                type="number"
                min="0"
                step="1"
                value={form.linkvertise.waitSeconds ?? 0}
                onChange={(v) => sf('linkvertise.waitSeconds', Number(v))}
                disabled={saving}
              />
            </div>
          </div>
        </section>

        <hr className="border-foreground/[0.06]" />

        <section>
          <SectionHeading>{t('linkvertise.sectionVerification')}</SectionHeading>
          <div className="space-y-4">
            <div>
              <FieldLabel>
                {t('linkvertise.url')} <span className="text-[#FF5722]">*</span>
              </FieldLabel>
              <FieldInput
                value={form.linkvertise.url ?? ''}
                onChange={(v) => sf('linkvertise.url', v)}
                disabled={saving}
                placeholder={t('linkvertise.urlPlaceholder')}
              />
              <FieldHint>{t('linkvertise.urlHint')}</FieldHint>
            </div>
            <div>
              <FieldLabel>{t('linkvertise.antiBypassToken')}</FieldLabel>
              <SecretInput
                value={form.linkvertise.antiBypassToken}
                configured={Boolean(form.linkvertise.antiBypassTokenConfigured)}
                onChange={(v) => sf('linkvertise.antiBypassToken', v)}
                disabled={saving}
                placeholder={t('linkvertise.antiBypassTokenPlaceholder')}
              />
              <FieldHint>{t('linkvertise.antiBypassTokenHint')}</FieldHint>
            </div>
          </div>
        </section>

        <div className="pt-6 border-t border-foreground/[0.06]">
          <div className="flex items-center gap-2 mb-3">
            <Info size={16} className="text-foreground" />
            <h4 className="text-sm font-semibold text-foreground">{tSettings('setupInstructions')}</h4>
          </div>
          <ul className="space-y-2 text-xs text-fg-dim leading-relaxed">
            <li>• {t('linkvertise.guideStep1')}{' '}
              <a href="https://publisher.linkvertise.com/" target="_blank" rel="noopener noreferrer" className="text-[#FF5722] hover:underline">
                Linkvertise Publisher Dashboard
              </a>
            </li>
            <li>• {t('linkvertise.guideStep2')}</li>
            <li>• {t('linkvertise.guideStep3')}</li>
            <li>• {t('linkvertise.guideStep4')} <code className="bg-sidebar px-1.5 py-0.5 rounded text-fg-secondary font-mono break-all select-all">{returnUrl}</code></li>
          </ul>
        </div>
      </div>
    </Drawer>
  );
}
