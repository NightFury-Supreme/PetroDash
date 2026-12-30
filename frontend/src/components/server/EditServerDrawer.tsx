"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Server,
  Loader2,
  RotateCcw,
  Globe,
  Egg,
} from "lucide-react";
import { EditServerDrawerSkeleton } from "./EditServerDrawerSkeleton";
import { useServerEdit } from "@/hooks/server";
import { serverManageRequest } from "@/hooks/server/manage";
import { Drawer, DeleteDrawer, SafeImage, StatusIndicator } from "@/components/ui";
import { RESOURCE_FIELDS, ResourceInputCard, ResourceKey, formatRateHint } from "./ResourceInputCard";
import { HourlyCostBanner } from "./HourlyCostBanner";
import { resolveCdnUrl } from "@/utils/cdn";
import { useToast } from "@/components/ui/ToastProvider";
import { useLocale, useTranslations } from "next-intl";

interface EditServerDrawerProps {
  isOpen?: boolean;
  serverId: string;
  onClose: () => void;
  onUpdate?: () => void;
  onReinstalled?: () => void;
}

export function EditServerDrawer({ isOpen = true, serverId, onClose, onUpdate, onReinstalled }: EditServerDrawerProps) {
  const { showError, showSuccess } = useToast();
  const t = useTranslations('Dashboard');
  const tManage = useTranslations('ServerManage');
  const tCommon = useTranslations('Common');
  const locale = useLocale();
  const [reinstallOpen, setReinstallOpen] = useState(false);

  const {
    loading,
    server,
    form,
    setForm,
    handleSave,
    saving,
    remaining,
    exceeds,
    violations,
    isFormValid,
    error,
    isServerHourly,
    billingRates,
    coins,
  } = useServerEdit(serverId, { enabled: isOpen });

  useEffect(() => {
    if (isOpen && error) {
      showError(error);
    }
  }, [isOpen, error, showError]);

  const updateValue = useCallback((key: ResourceKey, v: number) => {
    setForm((prev) => ({ ...prev, [key]: v }));
  }, [setForm]);

  const headerExtra = server?.suspended ? (
    <StatusIndicator status="suspended" label={t('suspended')} size="sm" />
  ) : null;

  const metaItems: React.ReactNode[] = [];
  if (server?.uuid) {
    metaItems.push(
      <span key="uuid" className="font-mono text-[11px] text-fg-subtle">
        UUID: {server.uuid.split('-')[0]}
      </span>
    );
  }
  if (server?.location) {
    metaItems.push(
      <span key="location" className="inline-flex min-w-0 items-center gap-1.5 text-xs text-fg-dim">
        {server.locationFlag ? (
          <SafeImage
            src={resolveCdnUrl(server.locationFlag) || server.locationFlag}
            alt=""
            className="h-3 w-3.5 shrink-0 rounded-[2px] object-cover"
            fallback={<Globe size={12} className="shrink-0 text-fg-dim" />}
          />
        ) : (
          <Globe size={12} className="shrink-0 text-fg-dim" />
        )}
        <span className="truncate max-w-[140px]">{server.location}</span>
      </span>
    );
  }
  if (server?.eggName) {
    metaItems.push(
      <span key="egg" className="inline-flex min-w-0 items-center gap-1.5 text-xs text-fg-dim">
        {server.eggIcon ? (
          <SafeImage
            src={resolveCdnUrl(server.eggIcon) || server.eggIcon}
            alt=""
            className="h-3.5 w-3.5 shrink-0 object-contain"
            fallback={<Egg size={12} className="shrink-0 text-fg-dim" />}
          />
        ) : (
          <Egg size={12} className="shrink-0 text-fg-dim" />
        )}
        <span className="truncate max-w-[140px]">{server.eggName}</span>
      </span>
    );
  }

  const subtitle = server && metaItems.length > 0 ? (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-dim">
      {metaItems.map((item, idx) => (
        <React.Fragment key={idx}>
          {idx > 0 && (
            <span className="select-none text-fg-ghost" aria-hidden="true">
              ·
            </span>
          )}
          {item}
        </React.Fragment>
      ))}
    </div>
  ) : (
    t('updateConfig')
  );

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={server?.name || t('editServer')}
      subtitle={subtitle}
      icon={<Server className="text-fg-secondary" size={22} />}
      headerExtra={headerExtra}
      footer={
        <div className="w-full">
          {!loading && isServerHourly && billingRates && (
            <HourlyCostBanner
              variant="footer"
              limits={form}
              rates={billingRates}
              coins={coins || 0}
              locationHourlyRate={server?.billing?.locationHourlyRate || 0}
              eggHourlyRate={server?.billing?.eggHourlyRate || 0}
              previousRate={server?.billing?.hourlyRate ?? null}
            />
          )}
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <button
              onClick={async (e) => {
                const success = await handleSave(e);
                if (success) {
                  showSuccess(t('serverUpdatedSuccess'));
                  if (onUpdate) onUpdate();
                  onClose();
                }
              }}
              disabled={saving || !isFormValid || server?.suspended || server?.status?.toLowerCase() === 'creating' || server?.status?.toLowerCase() === 'reinstalling'}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
                  saving || !isFormValid || server?.suspended || server?.status?.toLowerCase() === 'creating' || server?.status?.toLowerCase() === 'reinstalling'
                    ? "bg-surface-4 text-fg-dim border border-line cursor-not-allowed"
                    : "bg-[#FF5722] border border-[#FF5722] text-white hover:bg-[#F4511E]"
              }`}
            >
              {saving ? (
                <><Loader2 size={14} className="animate-spin shrink-0" /> {tCommon('saving')}</>
              ) : (
                t('saveChanges')
              )}
            </button>
          </div>
        </div>
      }
    >
      {loading ? (
        <EditServerDrawerSkeleton />
      ) : (
        <div className="space-y-6">
          <section>
            <h2 className="text-base font-semibold text-foreground">{t('serverDetails')}</h2>
            <p className="mt-0.5 text-sm text-fg-dim">{t('configBasicInfo')}</p>

            <label className="mb-2 mt-5 block text-sm font-medium text-fg-secondary">
              {t('serverName')} <span className="text-[#FF5722]">*</span>
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm(prev => ({...prev, name: e.target.value}))}
              placeholder={t('enterServerName')}
              className="h-[42px] w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60"
            />
            {violations.name && <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{violations.name}</p>}
          </section>

          <section className="mt-8 border-t border-foreground/[0.06] pt-6">
            <div className="flex items-center justify-between mb-0.5">
              <h2 className="text-base font-semibold text-foreground">{t('resourceLimits')}</h2>
            </div>
            <p className="text-sm text-fg-dim">{t('configResourceAlloc')}</p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
              {RESOURCE_FIELDS.map((field) => {
                const rateHint = isServerHourly && billingRates
                  ? formatRateHint(field.key, billingRates, t('billing.hrShort'), locale)
                  : undefined;
                return (
                  <ResourceInputCard
                    key={field.key}
                    field={field}
                    value={form[field.key]}
                    remaining={remaining[field.key]}
                    violation={violations[field.key]}
                    isExceeding={exceeds[field.key]}
                    hourlyMode={Boolean(isServerHourly)}
                    rateHint={rateHint}
                    updateValue={updateValue}
                  />
                );
              })}
            </div>
          </section>
          <section className="mt-8 flex flex-col gap-3 border-t border-foreground/[0.06] pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-red-600 dark:text-red-400">{tManage('settings.reinstallTitle')}</h2>
              <p className="mt-1 text-xs text-fg-dim">{tManage('settings.reinstallDesc')}</p>
            </div>
            <button
              type="button"
              disabled={Boolean(server?.suspended || server?.status?.toLowerCase() === 'creating' || server?.status?.toLowerCase() === 'reinstalling')}
              onClick={() => setReinstallOpen(true)}
              className="self-start sm:self-auto inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-red-600 dark:text-red-400 transition-colors hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw size={14} className="shrink-0" />
              {tManage('settings.reinstallBtn')}
            </button>
          </section>
        </div>
      )}

      <DeleteDrawer
        isOpen={reinstallOpen}
        onClose={() => setReinstallOpen(false)}
        onConfirm={async () => {
          await serverManageRequest('member', serverId, '/settings/reinstall', { method: 'POST' });
          showSuccess(tManage('settings.reinstallStarted'));
          if (onReinstalled) {
            onReinstalled();
            return;
          }
          if (onUpdate) onUpdate();
          onClose();
        }}
        entityType={tManage('settings.reinstallTitle')}
        entityName={server?.name || ''}
        warningPoints={[tManage('settings.warnReinstall'), tManage('settings.warnCannotUndo')]}
      />
    </Drawer>
  );
}
