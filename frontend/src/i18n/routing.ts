import { defineRouting } from 'next-intl/routing';
import { createNavigation } from 'next-intl/navigation';
export { useSearchParams, useParams, notFound } from 'next/navigation';

export const locales = [
  'en', 'es', 'fr', 'de', 'pt', 'it', 'nl', 'pl', 'ru', 'tr',
  'ar', 'hi', 'th', 'vi', 'id', 'zh', 'ja', 'ko',
] as const;
export type Locale = (typeof locales)[number];

export const localeLabels: Record<Locale, { label: string; flag: string; dir: 'ltr' | 'rtl' }> = {
  en: { label: 'English',          flag: '🇬🇧', dir: 'ltr' },
  es: { label: 'Español',          flag: '🇪🇸', dir: 'ltr' },
  fr: { label: 'Français',         flag: '🇫🇷', dir: 'ltr' },
  de: { label: 'Deutsch',          flag: '🇩🇪', dir: 'ltr' },
  pt: { label: 'Português (BR)',   flag: '🇧🇷', dir: 'ltr' },
  it: { label: 'Italiano',         flag: '🇮🇹', dir: 'ltr' },
  nl: { label: 'Nederlands',       flag: '🇳🇱', dir: 'ltr' },
  pl: { label: 'Polski',           flag: '🇵🇱', dir: 'ltr' },
  ru: { label: 'Русский',          flag: '🇷🇺', dir: 'ltr' },
  tr: { label: 'Türkçe',           flag: '🇹🇷', dir: 'ltr' },
  ar: { label: 'العربية',          flag: '🇸🇦', dir: 'rtl' },
  hi: { label: 'हिन्दी',            flag: '🇮🇳', dir: 'ltr' },
  th: { label: 'ไทย',              flag: '🇹🇭', dir: 'ltr' },
  vi: { label: 'Tiếng Việt',       flag: '🇻🇳', dir: 'ltr' },
  id: { label: 'Bahasa Indonesia', flag: '🇮🇩', dir: 'ltr' },
  zh: { label: '简体中文',         flag: '🇨🇳', dir: 'ltr' },
  ja: { label: '日本語',           flag: '🇯🇵', dir: 'ltr' },
  ko: { label: '한국어',           flag: '🇰🇷', dir: 'ltr' },
};

export const routing = defineRouting({
  locales,
  defaultLocale: 'en',
  localePrefix: 'as-needed',
});

export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
