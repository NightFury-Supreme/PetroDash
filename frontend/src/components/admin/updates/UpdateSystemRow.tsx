import React from 'react';

export function UpdateRow({
  icon,
  label,
  description,
  children,
  footer,
  topRight,
  tone = 'default',
  align = 'start',
}: {
  icon?: React.ReactNode;
  label: string;
  description: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  topRight?: React.ReactNode;
  tone?: 'default' | 'danger';
  align?: 'start' | 'center';
}) {
  const hasAction = children !== undefined && children !== null && children !== false;
  const hasTopRight = topRight !== undefined && topRight !== null && topRight !== false;

  return (
    <div className="px-5 py-4 transition hover:bg-foreground/[0.02]">
      <div
        className={`grid grid-cols-1 gap-4 ${
          align === 'center' ? 'md:items-center' : 'md:items-start'
        } ${hasTopRight ? 'md:grid-cols-[minmax(0,1fr)_auto]' : ''}`}
      >
        <div className="flex items-start gap-3">
          {icon && (
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center ${
                tone === 'danger' ? 'text-red-600 dark:text-red-400' : 'text-fg-secondary'
              }`}
            >
              {React.isValidElement(icon) && typeof icon.type !== 'string'
                ? React.cloneElement(icon as React.ReactElement<{ size?: number }>, { size: 16 })
                : icon}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p
              className={`text-sm font-semibold ${
                tone === 'danger' ? 'text-red-600 dark:text-red-400' : 'text-fg-secondary'
              }`}
            >
              {label}
            </p>
            <div
              className={`mt-0.5 text-[13px] leading-relaxed ${
                tone === 'danger' ? 'text-red-600/80 dark:text-red-400/80' : 'text-fg-dim'
              }`}
            >
              {description}
            </div>
          </div>
        </div>
        {hasTopRight && (
          <div className={`flex min-h-9 items-center md:justify-end ${align === 'center' ? 'ps-12 md:ps-0' : ''}`}>
            {topRight}
          </div>
        )}
      </div>
      {hasAction && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 md:ms-12">{children}</div>
      )}
      {footer && <div className="mt-4 md:ms-12">{footer}</div>}
    </div>
  );
}

export function UpdateSwitch({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ease-in-out focus:outline-none disabled:cursor-not-allowed disabled:opacity-40 ${
        checked ? 'bg-[#FF5722]' : 'bg-foreground/[0.15]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white transition duration-200 ease-in-out ${
          checked ? 'ltr:translate-x-6 rtl:-translate-x-6' : 'ltr:translate-x-1 rtl:-translate-x-1'
        }`}
      />
    </button>
  );
}
