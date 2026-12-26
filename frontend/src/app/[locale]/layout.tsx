import { resolveCdnUrl } from '@/utils/cdn';
import type { Metadata } from 'next';
import '../globals.css';
import Providers from '../providers';
import AuthGuard from '@/components/auth/AuthGuard';
import LayoutWithAds from '@/components/ads/LayoutWithAds';
import { ThemeScript } from '@/components/theme';

import { NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';

interface BrandingMetadata {
  siteName?: string;
  siteIcon?: string;
}

export async function generateMetadata(): Promise<Metadata> {
  let title = 'PteroDash';
  let icons: Metadata['icons'] | undefined = undefined;
  try {
    const base = (process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_BASE || 'http://127.0.0.1:4000').replace(/\/+$/, '');
    const res = await fetch(`${base}/api/config`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const s = (await res.json()) as { branding?: BrandingMetadata };
      if (s?.branding?.siteName) title = s.branding.siteName;
      if (s?.branding?.siteIcon) icons = { icon: resolveCdnUrl(s.branding.siteIcon) || s.branding.siteIcon };
    }
  } catch (err) {
    console.warn('Metadata config fetch failed:', err instanceof Error ? err.message : err);
  }
  if (!icons) icons = { icon: '/favicon.svg', shortcut: '/favicon.svg', apple: '/favicon.svg' };
  return { title, description: 'Premium Control Panel', icons } satisfies Metadata;
}

export default async function RootLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as (typeof routing.locales)[number])) {
    notFound();
  }

  setRequestLocale(locale);
  const messages = await getMessages({ locale });
  const dir: 'ltr' | 'rtl' = locale === 'ar' ? 'rtl' : 'ltr';

  return (
    <html lang={locale} dir={dir} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="font-sans antialiased bg-background text-foreground">
        <NextIntlClientProvider
          messages={messages}
          locale={locale}
          timeZone="UTC"
        >
          <Providers>
            <AuthGuard>
              <LayoutWithAds>
                {children}
              </LayoutWithAds>
            </AuthGuard>
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
