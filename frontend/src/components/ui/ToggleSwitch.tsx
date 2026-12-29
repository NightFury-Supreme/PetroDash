'use client';

interface ToggleSwitchProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  hideLabel?: boolean;
  compact?: boolean;
}

export function ToggleSwitch({
  label,
  description,
  checked,
  onChange,
  disabled = false,
  hideLabel = false,
  compact = false,
}: ToggleSwitchProps) {
  const switchButton = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex shrink-0 items-center rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-1 focus-visible:ring-foreground/30 disabled:cursor-not-allowed disabled:opacity-40 ${
        compact ? 'h-5 w-9' : 'h-6 w-11'
      } ${checked ? 'bg-[#FF5722]' : 'bg-foreground/[0.15]'}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block transform rounded-full bg-white transition duration-200 ease-in-out ${
          compact
            ? `h-3.5 w-3.5 ${checked ? 'ltr:translate-x-[18px] rtl:-translate-x-[18px]' : 'ltr:translate-x-[3px] rtl:-translate-x-[3px]'}`
            : `h-4 w-4 ${checked ? 'ltr:translate-x-6 rtl:-translate-x-6' : 'ltr:translate-x-1 rtl:-translate-x-1'}`
        }`}
      />
    </button>
  );

  if (hideLabel) {
    return switchButton;
  }

  return (
    <div className="flex w-full items-center justify-between gap-4 py-3">
      <div className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-fg-secondary">{label}</span>
        {description && <span className="mt-0.5 block text-[11px] text-fg-dim">{description}</span>}
      </div>
      {switchButton}
    </div>
  );
}
