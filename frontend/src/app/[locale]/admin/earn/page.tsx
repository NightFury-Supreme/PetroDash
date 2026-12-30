'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Coins, RefreshCw } from 'lucide-react';
import { useAdminEarn, type AdminEarnSettings } from '@/hooks/admin/earn/useAdminEarn';
import { AdminEarnHeader, AdminEarnContent } from '@/components/admin/earn';
import { AdminEarnSkeleton } from '@/components/skeletons/admin/earn/AdminEarnSkeleton';
import { ErrorState, DashboardButton, ErrorDescription } from '@/components/ui/ErrorState';

export default function AdminEarnPage() {
  const t = useTranslations('admin.earn');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');

  const { settings, loading, saving, error, save, load } = useAdminEarn();
  const [prevSettings, setPrevSettings] = useState<AdminEarnSettings | null>(null);
  const [form, setForm] = useState<AdminEarnSettings | null>(settings);

  if (settings && settings !== prevSettings) {
    setPrevSettings(settings);
    setForm(settings);
  }

  const setField = (path: string, value: unknown) => {
    setForm((prev) => {
      if (!prev) return prev;
      const parts = path.split('.');
      if (parts.some((p) => p === '__proto__' || p === 'constructor' || p === 'prototype')) {
        return prev;
      }
      if (parts[0] === 'linkvertise' && parts.length === 2) {
        return {
          ...prev,
          linkvertise: {
            ...prev.linkvertise,
            [parts[1]]: value,
          },
        };
      }
      if (parts.length === 1 && parts[0] === 'discordServers' && Array.isArray(value)) {
        return {
          ...prev,
          discordServers: value as AdminEarnSettings['discordServers'],
        };
      }
      return prev;
    });
  };

  const onSaveLinkvertise = async (override?: Partial<AdminEarnSettings['linkvertise']>) => {
    if (!form) return;
    const next = await save({ linkvertise: { ...form.linkvertise, ...override } });
    setForm(next);
  };

  const onSaveDiscordServers = async (servers: AdminEarnSettings['discordServers']) => {
    if (!form) return;
    const next = await save({ discordServers: servers });
    setForm(next);
  };

  if (error && !form) {
    const displayError = tErrorBackend.has(error) ? tErrorBackend(error) : error;
    return (
      <div className="flex flex-col bg-background min-h-screen">
        <ErrorState
          icon={<Coins strokeWidth={1.5} className="w-[64px] h-[64px] sm:w-[80px] sm:h-[80px]" />}
          kicker={t('loadErrorKicker')}
          title={t('failedToLoadEarnSettings')}
          errorString={displayError}
          description={<ErrorDescription error={error} topic={t('earnSettingsTopic')} />}
          buttons={
            <>
              <button
                type="button"
                onClick={() => load(true)}
                className="flex items-center gap-2 bg-[#FF5722] text-white hover:bg-[#ff6939] px-4 py-2 rounded-md text-[13px] font-medium transition-colors"
              >
                <RefreshCw className="w-[14px] h-[14px]" />
                {tCommon('retry')}
              </button>
              <DashboardButton variant="secondary" />
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen text-foreground font-sans">
      <div className="flex flex-col space-y-5 sm:space-y-6">
        <AdminEarnHeader />

        {loading && !form ? (
          <AdminEarnSkeleton />
        ) : (
          form && (
            <AdminEarnContent
              form={form}
              saving={saving}
              onChange={setField}
              onSaveLinkvertise={onSaveLinkvertise}
              onSaveDiscordServers={onSaveDiscordServers}
            />
          )
        )}
      </div>
    </div>
  );
}
