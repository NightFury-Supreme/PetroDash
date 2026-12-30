'use client';

import React, { useState } from 'react';
import { Clock, Info, Loader2, Trash2 } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { useTranslations } from 'next-intl';
import type { PurgeIncludeReasons, ServerPurgeConfig } from '@/hooks/admin/settings/useServerPurge';
import { splitHours, combineTimerToHours, type TimerUnit } from './purgeUtils';

interface PurgePolicyDrawerProps {
  isOpen: boolean;
  config: ServerPurgeConfig;
  saving: boolean;
  onClose: () => void;
  onSave: (patch: Partial<ServerPurgeConfig>) => Promise<void>;
}

export function PurgePolicyDrawer({
  isOpen,
  config,
  saving,
  onClose,
  onSave,
}: PurgePolicyDrawerProps) {
  const t = useTranslations('AdminSettings');
  const tCommon = useTranslations('Common');

  const [prevOpen, setPrevOpen] = useState(false);
  const [timerValue, setTimerValue] = useState(3);
  const [timerUnit, setTimerUnit] = useState<TimerUnit>('days');
  const [reasons, setReasons] = useState<PurgeIncludeReasons>(config.includeReasons);
  const [notifyOwners, setNotifyOwners] = useState(true);

  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen);
    if (isOpen) {
      const initial = splitHours(config.afterHours);
      setTimerValue(initial.value);
      setTimerUnit(initial.unit);
      setReasons({ ...config.includeReasons });
      setNotifyOwners(config.notifyOwners);
    }
  }

  const handleSave = async (enabledOverride?: boolean) => {
    await onSave({
      ...(enabledOverride !== undefined ? { enabled: enabledOverride } : {}),
      afterHours: combineTimerToHours(timerValue, timerUnit, config.afterHours),
      includeReasons: reasons,
      notifyOwners,
    });
    onClose();
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      closeOnEscape={!saving}
      title={t('purgePolicyTitle')}
      subtitle={t('purgePolicyDesc')}
      icon={<Clock size={20} />}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {config.enabled ? (
            <>
              <button
                type="button"
                onClick={() => void handleSave(false)}
                disabled={saving}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg border border-red-500/20 bg-red-500/10 px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-red-500 transition-colors hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? <Loader2 size={14} className="animate-spin shrink-0" /> : <><Trash2 size={14} className="shrink-0" /> {tCommon('disable')}</>}
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg border border-[#FF5722] bg-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors hover:bg-[#ff6939] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? <Loader2 size={14} className="animate-spin shrink-0" /> : tCommon('saveChanges')}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void handleSave(true)}
              disabled={saving}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg border border-[#FF5722] bg-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors hover:bg-[#ff6939] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin shrink-0" /> : t('purgeEnableBtn')}
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <section>
          <label htmlFor="purge-timer-value" className="mb-3 block text-[10px] font-semibold uppercase tracking-[0.12em] text-fg-faint">
            {t('purgeTimerLabel')}
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              id="purge-timer-value"
              type="number"
              min={1}
              max={timerUnit === 'days' ? 365 : 8760}
              value={timerValue}
              onChange={(e) => setTimerValue(Math.max(1, Number(e.target.value) || 1))}
              disabled={saving}
              className="h-[42px] min-w-0 flex-1 rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50"
            />
            <SelectDropdown
              value={timerUnit}
              onChange={(v) => setTimerUnit(v as TimerUnit)}
              disabled={saving}
              options={[
                { value: 'hours', label: t('purgeUnitHours') },
                { value: 'days', label: t('purgeUnitDays') },
              ]}
              className="w-full sm:w-36 shrink-0"
              buttonClassName="h-[42px] px-4 text-sm rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] text-fg-secondary hover:bg-foreground/[0.04] focus:border-[#FF5722]/60"
              menuClassName="bg-surface-1 border border-line-subtle"
            />
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-fg-faint">{t('purgeTimerDesc')}</p>
        </section>

        <hr className="border-foreground/[0.06]" />

        <section>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-fg-faint">
            {t('purgeReasonsTitle')}
          </p>
          <p className="mb-2 text-[11px] leading-relaxed text-fg-faint">{t('purgeReasonsDesc')}</p>
          <div className="flex flex-col">
            {([
              ['manual', t('purgeReasonManual')],
              ['renewalExpired', t('purgeReasonRenewal')],
              ['compliance', t('purgeReasonCompliance')],
              ['accountBanned', t('purgeReasonBanned')],
            ] as Array<[keyof PurgeIncludeReasons, string]>).map(([key, label], idx) => (
              <div key={key} className={idx !== 0 ? 'border-t border-foreground/[0.06]' : ''}>
                <ToggleSwitch
                  label={label}
                  checked={reasons[key]}
                  disabled={saving}
                  onChange={(checked) => setReasons((prev) => ({ ...prev, [key]: checked }))}
                />
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-foreground/[0.06] pt-5">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-fg-faint">
            {t('purgeNotificationsTitle')}
          </p>
          <ToggleSwitch
            label={t('purgeNotifyOwners')}
            description={t('purgeNotifyOwnersDesc')}
            checked={notifyOwners}
            disabled={saving}
            onChange={setNotifyOwners}
          />
        </section>

        <div className="flex items-start gap-2.5 border-t border-foreground/[0.06] pt-4 text-xs leading-relaxed text-fg-dim">
          <Info size={15} className="mt-0.5 shrink-0 text-fg-secondary" />
          <p>{t('purgeGraceBaselineNote')}</p>
        </div>
      </div>
    </Drawer>
  );
}
