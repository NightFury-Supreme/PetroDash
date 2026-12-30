'use client';

import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import { useAppConfig } from '@/hooks/useAppConfig';
import { useCurrentYear } from '@/hooks/useCurrentYear';
import { resolveCdnUrl } from '@/utils/cdn';
import LanguageSwitcher from './LanguageSwitcher';
import { ThemeToggle } from '@/components/theme';

export interface AuthCardProps {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  siteName?: string;
  siteIcon?: string;
}

export default function AuthCard({ title, subtitle, children, siteName, siteIcon }: AuthCardProps) {
  const tLegal = useTranslations('Legal');
  const { config } = useAppConfig();
  const year = useCurrentYear();

  const resolvedName = siteName || config.branding.siteName;
  const resolvedIcon = siteIcon ?? config.branding.siteIcon ?? '';
  const iconSrc = resolveCdnUrl(resolvedIcon) || '/logo.svg';
  const wallpaperUrl = '/auth.webp';

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] w-full flex flex-col lg:flex-row bg-background text-foreground font-sans overflow-x-hidden lg:overflow-hidden">
      <div className="w-full lg:w-[450px] xl:w-[500px] lg:h-full flex flex-col justify-between px-4 py-4 sm:p-8 lg:px-10 lg:py-4 xl:px-12 xl:py-3 overflow-y-auto z-10 custom-scrollbar shrink-0">
        <main id="main-content" tabIndex={-1} className="w-full max-w-[360px] mx-auto my-auto py-3 sm:py-6 lg:py-1 outline-none">
          <div className="flex items-center gap-3 mb-4 sm:mb-6 lg:mb-4">
            <img src={iconSrc} alt={resolvedName} className="h-9 sm:h-10 w-auto object-contain shrink-0" />
            <h1 className="truncate text-xl font-bold tracking-tight">{resolvedName}</h1>
          </div>
          {title && <h2 className="text-2xl font-bold mb-1.5 tracking-tight">{title}</h2>}
          {subtitle && <p className="text-[13px] text-fg-dim mb-5 sm:mb-7">{subtitle}</p>}
          {children}
        </main>

        <footer className="w-full max-w-[360px] mx-auto pt-2 pb-1 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-fg-dim">
            <span className="whitespace-nowrap">© {year} {resolvedName}</span>
            <nav aria-label={tLegal('legalLinks')} className="flex items-center gap-2.5">
              <Link href="/terms" className="inline-flex min-h-[44px] sm:min-h-0 items-center whitespace-nowrap py-2 sm:py-1 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] rounded">
                {tLegal('termsShort')}
              </Link>
              <Link href="/privacy" className="inline-flex min-h-[44px] sm:min-h-0 items-center whitespace-nowrap py-2 sm:py-1 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] rounded">
                {tLegal('privacyShort')}
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-1 shrink-0 ms-auto">
            <ThemeToggle align="right" direction="up" variant="ghost" />
            <LanguageSwitcher align="right" variant="ghost" />
          </div>
        </footer>
      </div>

      <div className="hidden lg:block flex-1 relative bg-background" aria-hidden="true">
        <picture>
          <source media="(min-width: 1024px)" srcSet={wallpaperUrl} />
          <img
            src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="
            alt=""
            aria-hidden="true"
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover"
          />
        </picture>
        <div className="absolute inset-y-0 start-0 w-[150px] lg:w-[350px] xl:w-[450px] ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-background via-background/60 to-transparent pointer-events-none z-10" />
        <div className="absolute inset-x-0 bottom-0 h-[250px] bg-gradient-to-t from-background via-background/40 to-transparent pointer-events-none z-10" />
      </div>
    </div>
  );
}
