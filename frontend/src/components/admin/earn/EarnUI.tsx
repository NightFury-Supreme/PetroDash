'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-fg-faint mb-3">
      {children}
    </p>
  );
}

export function FieldLabel({ children }: { children: React.ReactNode }) {
  return <label className="block text-sm font-medium text-fg-secondary mb-2">{children}</label>;
}

export function FieldInput({
  type = 'text',
  value,
  onChange,
  disabled = false,
  min,
  step,
  placeholder,
}: {
  type?: string;
  value: string | number;
  onChange: (v: string) => void;
  disabled?: boolean;
  min?: string;
  step?: string;
  placeholder?: string;
}) {
  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      min={min}
      step={step}
      placeholder={placeholder}
      className="w-full rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-foreground/[0.04] disabled:opacity-50"
    />
  );
}

export function FieldHint({ children }: { children: React.ReactNode }) {
  return <p className="text-[11px] text-fg-faint mt-1.5 leading-relaxed">{children}</p>;
}

export function ActionButton({
  onClick,
  loading,
  label,
  variant = 'primary',
  className = '',
  icon,
  onSuccess,
  onError,
  disabled: externalDisabled = false,
  title,
}: {
  onClick: () => Promise<void>;
  loading: boolean;
  label: string;
  variant?: 'primary' | 'danger';
  className?: string;
  icon?: React.ReactNode;
  onSuccess?: () => void;
  onError?: (err: string) => void;
  disabled?: boolean;
  title?: string;
}) {
  const tCommon = useTranslations('Common');
  const [running, setRunning] = useState(false);

  const handleClick = async () => {
    if (running || loading || externalDisabled) return;
    setRunning(true);
    try {
      await onClick();
      onSuccess?.();
    } catch (err: unknown) {
      onError?.(err instanceof Error ? err.message : tCommon('somethingWentWrong'));
    } finally {
      setRunning(false);
    }
  };

  const isDisabled = running || loading || externalDisabled;

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isDisabled}
      title={title}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
        running
          ? 'bg-surface-4 text-fg-dim border border-line cursor-not-allowed'
          : isDisabled
            ? `opacity-50 cursor-not-allowed ${
              variant === 'danger'
                ? 'border border-red-500/20 bg-red-500/10 text-red-500'
                : 'bg-[#FF5722] border border-[#FF5722] text-white'
            }`
            : variant === 'danger'
              ? 'border border-red-500/20 bg-red-500/10 text-red-500 hover:bg-red-500/20'
              : 'bg-[#FF5722] border border-[#FF5722] text-white hover:bg-[#ff6939]'
      } ${className}`}
    >
      {running ? (
        <>
          <Loader2 size={14} className="animate-spin" />
          {tCommon('saving')}
        </>
      ) : (
        <>
          {icon}
          {label}
        </>
      )}
    </button>
  );
}
