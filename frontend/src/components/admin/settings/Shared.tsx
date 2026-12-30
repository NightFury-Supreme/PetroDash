import React, { useState } from 'react';
import { Loader2, Image as ImageIcon, Pencil, Save } from 'lucide-react';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { useTranslations } from 'next-intl';

export const PayPalIcon = ({ size = 16, className = '' }: { size?: number; className?: string; strokeWidth?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M7.076 21.337H2.47a.641.641 0 0 1-.633-.74L4.944 3.72a.78.78 0 0 1 .77-.655h7.458c3.96 0 6.64 1.944 6.13 5.922-.444 3.473-2.67 5.257-5.83 5.257h-2.31l-.973 6.183a.64.64 0 0 1-.632.545l-2.481.365z" />
  </svg>
);

export const RazorpayIcon = ({ size = 16, className = '' }: { size?: number; className?: string; strokeWidth?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M22.436 0l-11.91 7.773-1.174 4.276 6.625-4.297L11.65 24h4.391l6.395-24zM14.26 10.098L3.389 17.166 1.564 24h9.008l3.688-13.902Z" />
  </svg>
);

export { GoogleIcon } from '@/components/ui/GoogleIcon';
export { DiscordIcon } from '@/components/ui/DiscordIcon';

export function SideItem({ icon: Icon, label, active, onClick }: { icon?: React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>; label: string; active?: boolean; onClick: () => void; }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`
        group
        relative
        flex
        shrink-0
        whitespace-nowrap
        lg:w-full
        lg:shrink
        items-center
        gap-2.5
        lg:gap-3
        rounded-lg
        px-2.5
        py-2
        text-start
        text-sm
        transition-colors
        focus-visible:outline-none
        focus-visible:ring-1
        focus-visible:ring-foreground/30

        ${
          active
            ? "bg-foreground/10 text-foreground"
            : "text-fg-dim hover:bg-foreground/5 hover:text-fg-body"
        }
      `}
    >
      {Icon && <Icon size={17} strokeWidth={1.75} className="shrink-0" />}
      <span className="truncate">{label}</span>
    </button>
  );
}

export { SelectDropdown, SettingsDropdown, type SelectDropdownOption, type SelectDropdownProps } from '@/components/ui';

export function SettingsRow({ 
  icon,
  label, 
  description, 
  children, 
  vertical: _vertical = false,
  displayValue,
  onSave,
  onEdit,
  disabled = false
}: { 
  icon?: React.ReactNode,
  label: string, 
  description: React.ReactNode, 
  children?: React.ReactNode, 
  vertical?: boolean,
  displayValue?: React.ReactNode,
  onSave?: () => Promise<void> | void,
  onEdit?: () => void,
  disabled?: boolean
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const tCommon = useTranslations('Common');

  const handleSave = async () => {
    if (!onSave || isSaving) return;
    setIsSaving(true);
    try {
      await onSave();
      setIsEditing(false);
    } catch {
      return;
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
  };

  const hasAction = displayValue !== undefined || Boolean(onEdit);

  return (
    <div className={`px-4 sm:px-5 py-4 transition ${disabled ? 'opacity-45 select-none' : 'hover:bg-foreground/[0.02]'}`}>
      <div className={`flex flex-col gap-3 md:grid md:gap-4 ${!hasAction ? 'md:grid-cols-[minmax(250px,1fr)_1fr]' : 'md:grid-cols-[minmax(250px,1fr)_1fr_150px]'} md:items-start`}>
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

          {hasAction && !isEditing && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                if (disabled) return;
                if (onEdit) onEdit();
                else setIsEditing(true);
              }}
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface-5 px-2.5 text-xs font-medium text-fg-secondary hover:bg-surface-card transition disabled:cursor-not-allowed disabled:opacity-50 md:hidden"
            >
              <Pencil size={11} /> {tCommon('edit')}
            </button>
          )}
        </div>

        <div className={`flex min-w-0 flex-col w-full justify-center ${displayValue === undefined ? 'md:items-end' : (isEditing ? '' : (icon ? 'ps-11 md:ps-0' : ''))}`}>
          {isEditing ? children : (displayValue !== undefined ? (
            <div className="min-w-0 break-words text-sm text-fg-secondary flex items-center md:justify-end md:h-9 tabular-nums">
              {displayValue === 'Enabled' ? (
                <StatusIndicator status="enabled" label={tCommon('enabled')} size="sm" className="uppercase tracking-wide" />
              ) : displayValue === 'Disabled' ? (
                <StatusIndicator status="disabled" label={tCommon('disabled')} size="sm" className="uppercase tracking-wide" />
              ) : (
                displayValue
              )}
            </div>
          ) : children)}
        </div>

        {hasAction && (
          <div className={`${isEditing ? 'flex' : 'hidden md:flex'} flex-wrap items-center justify-end gap-2`}>
            {!isEditing && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  if (disabled) return;
                  if (onEdit) {
                    onEdit();
                  } else {
                    setIsEditing(true);
                  }
                }}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface-5 px-3 text-xs font-medium text-fg-secondary hover:bg-surface-card transition disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Pencil size={11} /> {tCommon('edit')}
              </button>
            )}
            {isEditing && (
              <>
                <button
                  type="button"
                  onClick={handleCancel}
                  className="flex h-9 items-center gap-1.5 rounded-lg border border-line-subtle bg-surface-5 px-3 text-xs font-medium text-fg-secondary hover:bg-surface-card transition disabled:opacity-50"
                  disabled={isSaving}
                >
                  {tCommon('cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition disabled:cursor-not-allowed bg-[#FF5722] hover:bg-[#F4511E] text-white"
                  disabled={isSaving}
                >
                  {isSaving ? <Loader2 size={16} className="animate-spin" /> : <><Save size={14} /> {tCommon('save')}</>}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export { SettingsDrawerRow } from './SettingsDrawerRow';


export function SiteIconDisplay({ src, alt = '' }: { src: string; alt?: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!src || failedSrc === src) return <ImageIcon size={20} />;
  return (
    <img
      src={src}
      alt={alt}
      className="h-[26px] w-[26px] object-contain"
      onError={() => setFailedSrc(src)}
    />
  );
}
