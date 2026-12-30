import React, { useState } from 'react';
import { Check, AlertCircle, Pencil, Save } from 'lucide-react';
import { useTranslations } from "next-intl";
import { useAdminInfoRowValidation } from './useAdminInfoRowValidation';

interface InfoRowProps {
  icon: React.ReactNode;
  label: string;
  description: string;
  value: React.ReactNode;
  editing?: boolean;
  draft?: unknown;
  field?: string;
  status?: React.ReactNode;
  action?: React.ReactNode;
  customEdit?: React.ReactNode;
  onEdit?: () => void;
  onDraft?: (val: unknown) => void;
  onSave?: () => Promise<boolean>;
  onCancel?: () => void;
  onCheckUsername?: (username: string, signal?: AbortSignal) => Promise<{ available: boolean }>;
  hideEditButton?: boolean;
}

export function InfoRow({
  icon,
  label,
  description,
  value,
  editing,
  draft,
  field,
  status,
  action,
  customEdit,
  onEdit,
  onDraft,
  onSave,
  onCancel,
  onCheckUsername,
  hideEditButton,
}: InfoRowProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [touched, setTouched] = useState(false);
  const t = useTranslations('admin.users');

  const [prevEditing, setPrevEditing] = useState(editing);

  if (prevEditing !== editing) {
    setPrevEditing(editing);
    if (!editing) {
      setIsLoading(false);
      setIsSaved(false);
      setTouched(false);
    }
  }

  const { usernameAvail, validation, canSave } = useAdminInfoRowValidation({
    field,
    editing,
    draft,
    value,
    onCheckUsername,
  });

  const handleSave = async () => {
    setTouched(true);
    if (!canSave || !onSave) return;
    setIsLoading(true);
    try {
      const success = await onSave();
      setIsLoading(false);
      if (success !== false) {
        setIsSaved(true);
        setTimeout(() => {
          setIsSaved(false);
          onCancel?.();
        }, 1000);
      }
    } catch {
      setIsLoading(false);
    }
  };

  const hasActions = !hideEditButton || Boolean(action) || Boolean(editing);

  return (
    <div className="px-4 py-4 sm:px-5 transition hover:bg-foreground/[0.02]">
      <div className="flex flex-col gap-2.5 md:grid md:gap-4 md:grid-cols-[minmax(250px,1fr)_1fr_auto] md:items-start">
        <div className="flex items-center justify-between gap-3 md:contents">
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <div
              className={`flex shrink-0 items-center justify-center text-fg-muted ${
                field === 'avatar' ? 'cursor-pointer transition hover:opacity-80' : 'h-9 w-9'
              }`}
              onClick={field === 'avatar' ? onEdit : undefined}
            >
              {React.isValidElement(icon) ? (field === 'avatar' ? icon : React.cloneElement(icon as React.ReactElement<{ size?: number }>, { size: 16 })) : icon}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-fg-secondary">{label}</p>
              <p className="mt-0.5 text-[13px] text-fg-dim">{description}</p>
            </div>
          </div>

          {!editing && hasActions && (
            <div className="flex shrink-0 items-center gap-2 md:hidden">
              {action}
              {!hideEditButton && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface-5 px-2.5 text-xs font-medium text-fg-secondary hover:bg-surface-card transition whitespace-nowrap"
                >
                  <Pencil size={13} /> {t('edit')}
                </button>
              )}
            </div>
          )}
        </div>

        <div className={`${!editing && hideEditButton && !action ? 'md:col-span-2' : ''} ${!editing && value === null ? 'hidden md:block' : ''} ${editing ? '' : field === 'avatar' ? 'ps-[66px] md:ps-0' : 'ps-[50px] md:ps-0'}`}>
          {editing ? (
            <div
              className="w-full"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isLoading) { e.preventDefault(); handleSave(); }
                if (e.key === 'Escape' && !isLoading) { e.preventDefault(); onCancel?.(); }
              }}
            >
              {customEdit ? (
                customEdit
              ) : (
                <input
                  autoFocus
                  aria-label={label}
                  value={typeof draft === 'string' || typeof draft === 'number' ? draft : ''}
                  onChange={(e) => {
                    onDraft?.(e.target.value);
                    setTouched(true);
                  }}
                  onBlur={() => setTouched(true)}
                  disabled={isLoading}
                  className={`h-9 w-full rounded-lg border bg-surface-1 px-3 text-sm text-fg-secondary outline-none focus:ring-1 transition-all disabled:opacity-50 ${
                    touched && validation && !validation.valid
                      ? 'border-red-400/30 focus:ring-red-400/20'
                      : 'border-[#FF5722]/50 focus:ring-[#FF5722]/50'
                  }`}
                />
              )}
              {validation && (touched || usernameAvail !== 'idle') && validation.message && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`mt-2 flex items-center gap-1.5 text-[11px] ${
                    validation.valid ? 'text-emerald-600 dark:text-emerald-400/70' : 'text-red-600 dark:text-red-400/70'
                  }`}
                >
                  {usernameAvail === 'checking' ? (
                    <span className="h-2.5 w-2.5 rounded-full border-[1.5px] border-current border-t-transparent animate-spin" />
                  ) : validation.valid ? (
                    <Check size={11} />
                  ) : (
                    <AlertCircle size={11} />
                  )}
                  <span>{validation.message}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex min-h-7 md:h-9 min-w-0 items-center md:justify-end gap-2 text-sm text-fg-secondary">
              {React.isValidElement(value) ? value : <span className="truncate text-sm text-fg-secondary">{value}</span>}
              {status &&
                (typeof status === 'string' ? (
                  <span className="shrink-0 rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                    {status}
                  </span>
                ) : (
                  status
                ))}
            </div>
          )}
        </div>

        {hasActions && (
          <div className={`${editing ? 'flex' : 'hidden md:flex'} items-center justify-end gap-2`}>
            {action}
            {editing ? (
              <>
                <button
                  type="button"
                  onClick={onCancel}
                  disabled={isLoading || isSaved}
                  className="flex h-9 items-center gap-1.5 rounded-lg border border-line-subtle bg-surface-5 px-3 text-xs font-medium text-fg-secondary hover:bg-surface-card transition disabled:opacity-50"
                >
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isLoading || isSaved || !canSave}
                  className={`flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition disabled:cursor-not-allowed ${
                    isSaved
                      ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                      : isLoading || !canSave
                      ? 'bg-surface-highest text-fg-dim'
                      : 'bg-[#FF5722] hover:bg-[#F4511E] text-white'
                  }`}
                >
                  {isLoading && !isSaved ? (
                    <span className="h-3.5 w-3.5 rounded-full border-2 border-foreground/20 border-t-foreground animate-spin" />
                  ) : isSaved ? (
                    <Check size={14} />
                  ) : (
                    <Save size={14} />
                  )}
                  {isSaved ? t('saved') : t('save')}
                </button>
              </>
            ) : (
              !hideEditButton && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface-5 px-3 text-xs font-medium text-fg-secondary hover:bg-surface-card transition"
                >
                  <Pencil size={14} /> {t('edit')}
                </button>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}
