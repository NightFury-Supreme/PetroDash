'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useTheme, type ThemeMode } from './ThemeProvider';

export interface ThemeToggleProps {
  align?: 'left' | 'right';
  direction?: 'up' | 'down';
  variant?: 'outline' | 'ghost';
}

export function ThemeToggle({
  align = 'right',
  direction = 'down',
  variant = 'ghost',
}: ThemeToggleProps) {
  const tCommon = useTranslations('Common');
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleMouseDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const options: Array<{ value: ThemeMode; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = [
    { value: 'light', label: tCommon('themeLight'), icon: Sun },
    { value: 'dark', label: tCommon('themeDark'), icon: Moon },
    { value: 'system', label: tCommon('themeSystem'), icon: Monitor },
  ];

  const activeModeLabel =
    theme === 'system'
      ? tCommon('themeSystem')
      : theme === 'light'
      ? tCommon('themeLight')
      : tCommon('themeDark');
  const iconSize = variant === 'ghost' ? 18 : 14;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${tCommon('theme')}: ${activeModeLabel}`}
        title={`${tCommon('theme')}: ${activeModeLabel}`}
        className={[
          'flex items-center justify-center transition-colors select-none focus:outline-none focus-visible:ring-1 focus-visible:ring-[#FF5722] cursor-pointer',
          variant === 'outline'
            ? 'h-[30px] w-[30px] rounded-[7px] text-fg-dim border border-line bg-background hover:border-line-strong hover:text-fg-secondary'
            : 'min-h-[44px] min-w-[44px] sm:min-h-8 sm:min-w-8 text-fg-dim hover:text-fg-secondary bg-transparent rounded-lg p-2',
        ].join(' ')}
      >
        <Sun size={iconSize} className="shrink-0 dark:hidden" />
        <Moon size={iconSize} className="shrink-0 hidden dark:block" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={tCommon('theme')}
          className={[
            'absolute',
            direction === 'up' ? 'bottom-full mb-2' : 'top-full mt-2',
            align === 'right' ? 'end-0' : 'start-0',
            'z-50 min-w-[152px] rounded-[10px] border border-line bg-surface-3 py-1.5 overflow-hidden',
            'shadow-2xl shadow-black/20 dark:shadow-black/60',
            direction === 'up'
              ? 'animate-in fade-in slide-in-from-bottom-2 duration-150'
              : 'animate-in fade-in slide-in-from-top-2 duration-150',
          ].join(' ')}
        >
          {options.map((opt) => {
            const Icon = opt.icon;
            const isSelected = theme === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                onClick={() => {
                  setTheme(opt.value);
                  setOpen(false);
                }}
                className={[
                  'w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-start transition-colors duration-100 focus:outline-none',
                  isSelected
                    ? 'text-foreground bg-[#FF5722]/10'
                    : 'text-fg-muted hover:text-foreground hover:bg-surface-5',
                ].join(' ')}
              >
                <Icon size={14} className={isSelected ? 'text-[#FF5722] shrink-0' : 'shrink-0'} />
                <span className="flex-1 leading-none">{opt.label}</span>
                {isSelected && <Check size={12} className="text-[#FF5722] shrink-0" aria-hidden />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
