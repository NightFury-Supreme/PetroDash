'use client';

import { useTranslations } from 'next-intl';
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
  const t = useTranslations('Auth');
  const { config } = useAppConfig();
  const year = useCurrentYear();

  const resolvedName = siteName || config.branding.siteName;
  const resolvedIcon = siteIcon ?? config.branding.siteIcon ?? '';
  const iconSrc = resolveCdnUrl(resolvedIcon) || '/logo.svg';
  const wallpaperUrl = '/auth.webp';

  return (
    <div className="min-h-[100dvh] w-full flex flex-col lg:flex-row bg-background text-foreground font-sans overflow-hidden">
      <div className="w-full lg:w-[450px] xl:w-[500px] flex flex-col justify-between p-8 sm:p-12 lg:p-10 xl:p-12 overflow-y-auto z-10 custom-scrollbar shrink-0">
        <div className="w-full max-w-[360px] mx-auto my-auto py-8">
          <div className="flex items-center gap-3 mb-8">
            <img src={iconSrc} alt={resolvedName} className="h-10 w-auto object-contain" />
            <h1 className="text-xl font-bold tracking-tight">{resolvedName}</h1>
          </div>
          {title && <h2 className="text-2xl font-bold mb-1.5 tracking-tight">{title}</h2>}
          {subtitle && <p className="text-[13px] text-fg-dim mb-8">{subtitle}</p>}
          {children}
        </div>

        <div className="w-full max-w-[360px] mx-auto pb-2 flex items-center justify-between">
          <span className="text-[11px] text-fg-ghost select-none">
            © {year} {resolvedName}
          </span>
          <div className="flex items-center gap-2">
            <ThemeToggle align="right" direction="up" variant="outline" />
            <LanguageSwitcher align="right" />
          </div>
        </div>
      </div>

      <div className="hidden lg:block flex-1 relative bg-background">
        <img
          src={wallpaperUrl}
          alt={t('wallpaperAlt')}
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-y-0 start-0 w-[150px] lg:w-[350px] xl:w-[450px] ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-background via-background/60 to-transparent pointer-events-none z-10" />
        <div className="absolute inset-x-0 bottom-0 h-[250px] bg-gradient-to-t from-background via-background/40 to-transparent pointer-events-none z-10" />
      </div>
    </div>
  );
}
