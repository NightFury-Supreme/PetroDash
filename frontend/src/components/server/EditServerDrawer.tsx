"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Server,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { EditServerDrawerSkeleton } from "./EditServerDrawerSkeleton";
import { useServerEdit } from "@/hooks/server";
import { serverManageRequest } from "@/hooks/server/manage";
import { Drawer, DeleteDrawer, SafeImage } from "@/components/ui";
import { RESOURCE_FIELDS, ResourceInputCard, ResourceKey, formatRateHint } from "./ResourceInputCard";
import { HourlyCostBanner } from "./HourlyCostBanner";
import { resolveCdnUrl } from "@/utils/cdn";
import { useToast } from "@/components/ui/ToastProvider";
import { useTranslations } from "next-intl";

interface EditServerDrawerProps {
  serverId: string;
  onClose: () => void;
  onUpdate?: () => void;
  onReinstalled?: () => void;
}

export function EditServerDrawer({ serverId, onClose, onUpdate, onReinstalled }: EditServerDrawerProps) {
  const { showError, showSuccess } = useToast();
  const t = useTranslations('Dashboard');
  const tManage = useTranslations('ServerManage');
  const tCommon = useTranslations('Common');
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
  } = useServerEdit(serverId);

  useEffect(() => {
    if (error) {
      showError(error);
    }
  }, [error, showError]);

  const updateValue = useCallback((key: ResourceKey, v: number) => {
    setForm((prev) => ({ ...prev, [key]: v }));
  }, [setForm]);

  const headerExtra = server ? (
    <div className="flex items-center gap-2 text-xs text-fg-dim">
      <span className="inline-flex items-center gap-1.5">
        {server.locationFlag && (
          <SafeImage 
            src={resolveCdnUrl(server.locationFlag) || server.locationFlag}
            alt="" 
            className="w-4 h-3 object-cover rounded-sm opacity-80"
          />
        )}
        <span className="truncate max-w-[120px]">{server.location || tCommon('unknown')}</span>
      </span>

      <span className="text-fg-ghost">|</span>

      <span className="inline-flex items-center gap-1.5">
        {server.eggIcon && (
          <SafeImage 
            src={resolveCdnUrl(server.eggIcon) || server.eggIcon}
            alt="" 
            className="w-3.5 h-3.5 object-contain opacity-80"
          />
        )}
        <span className="truncate max-w-[120px]">{server.eggName || tCommon('unknown')}</span>
      </span>
    </div>
  ) : null;

  return (
    <Drawer
      isOpen={true}
      onClose={onClose}
      title={server?.name || t('editServer')}
      subtitle={server?.uuid ? `UUID: ${server.uuid.split('-')[0]}...` : t('updateConfig')}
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
          <div className="flex items-center justify-end gap-2 w-full">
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
              className={`flex min-w-[140px] max-w-[300px] items-center justify-center gap-2 rounded-lg px-5 py-2 text-sm font-medium transition-all ${
                  saving || !isFormValid || server?.suspended || server?.status?.toLowerCase() === 'creating' || server?.status?.toLowerCase() === 'reinstalling'
                    ? "bg-surface-4 text-fg-dim border border-line cursor-not-allowed"
                    : "bg-[#FF5722] border border-[#FF5722] text-white hover:bg-[#F4511E]"
              }`}
            >
              {saving ? (
                <><Loader2 size={16} className="animate-spin" /> {tCommon('saving')}</>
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
              className="w-full rounded-lg border border-line bg-surface-4 px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60"
            />
            {violations.name && <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{violations.name}</p>}
          </section>

          <section className="mt-8">
            <div className="flex items-center justify-between mb-0.5">
              <h2 className="text-base font-semibold text-foreground">{t('resourceLimits')}</h2>
            </div>
            <p className="text-sm text-fg-dim">{t('configResourceAlloc')}</p>

            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
              {RESOURCE_FIELDS.map((field) => {
                const rateHint = isServerHourly && billingRates
                  ? formatRateHint(field.key, billingRates, t('billing.hrShort'))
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
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-600 dark:text-red-400 transition-colors hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw size={14} />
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
