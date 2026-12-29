'use client';

import React from 'react';

export const PLAN_INPUT_CLASS =
  'h-11 w-full rounded-lg border border-line-subtle bg-surface-4 px-3.5 text-sm text-foreground placeholder:text-fg-faint outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-surface-3 disabled:opacity-50';

export const PLAN_TEXTAREA_CLASS =
  'w-full rounded-lg border border-line-subtle bg-surface-4 px-3.5 py-2.5 text-sm text-foreground placeholder:text-fg-faint outline-none transition-colors focus:border-[#FF5722]/60 focus:bg-surface-3 disabled:opacity-50';

export const PLAN_SELECT_BTN_CLASS =
  'h-11 text-sm bg-surface-4 border border-line-subtle text-foreground hover:bg-surface-3 hover:border-line-focus transition-colors';

export function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="mb-2 block text-xs font-medium text-fg-dim">
      {children}
    </label>
  );
}

export function FieldHint({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-1.5 text-[11px] text-fg-faint">
      {children}
    </p>
  );
}

export interface PlanInlineToggleOption<T extends string> {
  value: T;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

export function PlanInlineToggle<T extends string>({
  value,
  options,
  onChange,
  disabled = false,
}: {
  value: T;
  options: [PlanInlineToggleOption<T>, PlanInlineToggleOption<T>];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="inline-flex w-full shrink-0 items-center gap-4 sm:w-auto">
      {options.map((opt, idx) => {
        const active = value === opt.value;
        const Icon = opt.icon;
        return (
          <React.Fragment key={opt.value}>
            {idx === 1 && <span aria-hidden="true" className="h-4 w-px bg-foreground/15" />}
            <button
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onChange(opt.value)}
              className={`relative inline-flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap px-3 text-[13px] font-medium transition-colors duration-200 disabled:opacity-50 sm:flex-none ${
                active ? 'text-foreground' : 'text-fg-dim hover:text-fg-body'
              }`}
            >
              <Icon size={14} className={`shrink-0 transition-colors duration-200 ${active ? 'text-[#FF5722]' : ''}`} />
              <span>{opt.label}</span>
              <span
                aria-hidden="true"
                className={`absolute bottom-0.5 left-1/2 h-[2px] w-7 -translate-x-1/2 rounded-full bg-[#FF5722] transition-all duration-200 ease-out ${
                  active ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                }`}
              />
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}
