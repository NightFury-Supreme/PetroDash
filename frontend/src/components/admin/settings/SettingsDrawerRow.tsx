import React, { useState } from 'react';
import { Loader2, Trash2, Pencil } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { useTranslations } from 'next-intl';

export function SettingsDrawerRow({
  icon,
  label,
  description,
  enabled,
  onToggle,
  onSave,
  children
}: {
  icon?: React.ReactNode,
  label: string,
  description: React.ReactNode,
  enabled?: boolean,
  onToggle?: (enabled: boolean) => Promise<void>,
  onSave: () => Promise<void>,
  children?: React.ReactNode
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const t = useTranslations('AdminSettings');
  const tCommon = useTranslations('Common');
  
  const isBusy = isSaving || isToggling;

  const handleToggle = async (targetState: boolean) => {
    if (!onToggle || isBusy) return;
    setIsToggling(true);
    try {
      await onToggle(targetState);
      setIsOpen(false);
    } catch {
      return;
    } finally {
      setIsToggling(false);
    }
  };

  const handleSave = async () => {
    if (isBusy) return;
    setIsSaving(true);
    try {
      await onSave();
      setIsOpen(false);
    } catch {
      return;
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="px-4 sm:px-5 py-4 transition hover:bg-foreground/[0.02]">
      <div className="flex flex-col gap-2.5 md:grid md:gap-4 md:grid-cols-[minmax(250px,1fr)_1fr_150px] md:items-start">
        <div className="flex items-start justify-between gap-3 md:contents">
          <div className="flex min-w-0 items-start gap-3">
            {icon && (
              <div className="flex h-8 w-8 md:h-9 md:w-9 shrink-0 items-center justify-center text-fg-secondary">
                {React.isValidElement(icon) && typeof icon.type !== 'string' ? React.cloneElement(icon as React.ReactElement<{ size?: number }>, { size: 16 }) : icon}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-fg-secondary">{label}</p>
              <div className="mt-0.5 text-xs sm:text-[13px] text-fg-dim">{description}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface-5 px-2.5 text-xs font-medium text-fg-secondary hover:bg-surface-card transition md:hidden"
          >
            <Pencil size={11} /> {tCommon('edit')}
          </button>
        </div>

        <div className={`flex flex-col w-full justify-center ${icon ? 'ps-11 md:ps-0' : ''}`}>
          <div className="text-sm text-fg-secondary flex items-center md:justify-end md:h-9">
            {enabled !== undefined && (
              <StatusIndicator
                status={enabled ? 'enabled' : 'disabled'}
                label={enabled ? tCommon('enabled') : tCommon('disabled')}
              />
            )}
          </div>
        </div>

        <div className="hidden md:flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface-5 px-3 text-xs font-medium text-fg-secondary hover:bg-surface-card transition"
          >
            <Pencil size={11} /> {tCommon('edit')}
          </button>
        </div>
      </div>
      
      <Drawer
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={t('configureTitle', { item: label })}
        subtitle={typeof description === 'string' ? description : t('updateThisSetting')}
        icon={icon}
        footer={
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            {enabled !== undefined && onToggle ? (
              enabled ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleToggle(false)}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-all border border-red-500/20 bg-red-500/10 text-red-500 hover:bg-red-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                    disabled={isBusy}
                  >
                    {isToggling ? <Loader2 size={14} className="animate-spin shrink-0" /> : <><Trash2 size={14} className="shrink-0" /> {tCommon('disable')}</>}
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-all hover:bg-[#FF4500] disabled:opacity-50 disabled:cursor-not-allowed"
                    disabled={isBusy}
                  >
                    {isSaving ? <Loader2 size={14} className="animate-spin shrink-0" /> : tCommon('saveChanges')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handleToggle(true)}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-all hover:bg-[#FF4500] disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={isBusy}
                >
                  {isToggling ? <Loader2 size={14} className="animate-spin shrink-0" /> : t('enableIntegration')}
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-all hover:bg-[#FF4500] disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isBusy}
              >
                {isSaving ? <Loader2 size={14} className="animate-spin shrink-0" /> : tCommon('saveChanges')}
              </button>
            )}
          </div>
        }
      >
        {children ? (
          <div className="space-y-5 px-1 py-2">
             {children}
          </div>
        ) : (
          <div className="py-10 text-center flex flex-col items-center">
             <div className="text-fg-faint mb-4 flex items-center justify-center">
                {icon}
             </div>
             <p className="text-fg-dim text-sm max-w-[250px] mx-auto">{t('noAdditionalConfig')}</p>
          </div>
        )}
      </Drawer>
    </div>
  );
}
