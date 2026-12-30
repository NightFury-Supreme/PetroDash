'use client';

import { useState, useRef, useEffect, useTransition } from 'react';
import { useRouter, usePathname, locales, localeLabels, type Locale } from '@/i18n/routing';
import { useTranslations, useLocale } from 'next-intl';
import { Globe, ChevronDown, Check } from 'lucide-react';

export default function LanguageSwitcher({
  align = 'left',
  direction = 'up',
  variant = 'outline',
}: {
  align?: 'left' | 'right';
  direction?: 'up' | 'down';
  variant?: 'outline' | 'ghost';
} = {}) {
  const tCommon = useTranslations('Common');
  const tAuth = useTranslations('Auth');
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const pathname = usePathname();
  const ref = useRef<HTMLDivElement>(null);

  let activeLocale: Locale = 'en';
  try {
    const detected = useLocale();
    if (locales.includes(detected as Locale)) {
      activeLocale = detected as Locale;
    }
  } catch {
    activeLocale = 'en';
  }

  const current = localeLabels[activeLocale] || localeLabels.en;

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  const switchLocale = (locale: Locale) => {
    setOpen(false);
    startTransition(() => {
      router.replace(pathname || '/', { locale });
    });
  };

  const localeEntries = Object.entries(localeLabels) as [Locale, (typeof localeLabels)[Locale]][];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={tCommon('selectLanguage')}
        disabled={isPending}
        className={[
          'flex items-center gap-1.5 transition-all duration-150 select-none focus:outline-none focus-visible:ring-1 focus-visible:ring-[#FF5722]',
          variant === 'outline'
            ? 'min-h-[44px] sm:min-h-8 px-2.5 py-1.5 rounded-[7px] text-[12px] font-medium text-fg-dim border border-line bg-background hover:border-line-strong hover:text-fg-secondary'
            : 'min-h-[44px] min-w-[44px] sm:min-h-8 sm:min-w-8 justify-center text-fg-dim hover:text-fg-secondary bg-transparent rounded-lg px-2 py-1.5',
          isPending ? 'opacity-50 cursor-wait' : 'cursor-pointer',
        ].join(' ')}
      >
        <Globe size={variant === 'ghost' ? 16 : 13} className="shrink-0" />
        {variant === 'outline' && (
          <span className="hidden sm:inline leading-none">{current.flag}</span>
        )}
        <span className={`hidden sm:inline leading-none ${variant === 'ghost' ? 'text-sm ms-0.5' : ''}`}>
          {variant === 'ghost' ? activeLocale.toUpperCase() : current.label}
        </span>
        <ChevronDown
          size={variant === 'ghost' ? 14 : 11}
          className={`shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={tCommon('languageOptions')}
          className={[
            'absolute',
            direction === 'up' ? 'bottom-full mb-2' : 'top-full mt-2',
            align === 'right' ? 'end-0' : 'start-0',
            'z-50 min-w-[195px] max-w-[calc(100vw-2rem)] max-h-[300px]',
            'rounded-[10px] border border-line bg-surface-1',
            'shadow-2xl shadow-black/20 dark:shadow-black/60',
            'py-1.5 overflow-y-auto overscroll-contain animate-tab-enter',
          ].join(' ')}
        >
          {localeEntries.map(([locale, meta]) => {
            const isActive = locale === activeLocale;
            return (
              <button
                key={locale}
                type="button"
                role="option"
                aria-selected={isActive}
                onClick={() => switchLocale(locale)}
                className={[
                  'w-full flex items-center gap-3 px-3 py-2',
                  'text-[13px] text-start transition-colors duration-100',
                  'focus:outline-none',
                  isActive
                    ? 'text-foreground bg-[#FF5722]/10'
                    : 'text-fg-muted hover:text-foreground hover:bg-surface-5',
                ].join(' ')}
              >
                <span className="text-base leading-none w-5 shrink-0 text-center" aria-hidden>
                  {meta.flag}
                </span>
                <span className="flex-1 leading-none">{meta.label}</span>
                {meta.dir === 'rtl' && (
                  <span className="text-[10px] text-fg-faint font-mono uppercase shrink-0">{tAuth('rtlBadge')}</span>
                )}
                {isActive && (
                  <Check size={12} className="text-[#FF5722] shrink-0" aria-hidden />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
