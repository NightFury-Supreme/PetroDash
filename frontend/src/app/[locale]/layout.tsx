import { resolveCdnUrl } from '@/utils/cdn';
import { fetchServerPublicConfig } from '@/utils/serverFetch';
import type { Metadata } from 'next';
import '../globals.css';
import Providers from '../providers';
import AuthGuard from '@/components/auth/AuthGuard';
import LayoutWithAds from '@/components/ads/LayoutWithAds';
import { ThemeScript } from '@/components/theme';
import { HtmlAttributionComment } from '@/components/legal';
import { pickNamespaces, ROOT_NAMESPACES } from '@/i18n/messageScopes';

import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing, localeLabels, type Locale } from '@/i18n/routing';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const safeLocale = routing.locales.includes(locale as (typeof routing.locales)[number])
    ? locale
    : routing.defaultLocale;
  const tCommon = await getTranslations({ locale: safeLocale, namespace: 'Common' });
  const cfg = await fetchServerPublicConfig();
  const title = cfg?.branding?.siteName || 'PteroDash';
  const icons: Metadata['icons'] = cfg?.branding?.siteIcon
    ? { icon: resolveCdnUrl(cfg.branding.siteIcon) || cfg.branding.siteIcon }
    : { icon: '/favicon.svg', shortcut: '/favicon.svg', apple: '/favicon.svg' };
  return { title, description: tCommon('metaDescription'), icons } satisfies Metadata;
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
  const [messages, tCommon, initialConfig] = await Promise.all([
    getMessages({ locale }),
    getTranslations({ locale, namespace: 'Common' }),
    fetchServerPublicConfig(),
  ]);
  const scopedMessages = pickNamespaces(messages, ROOT_NAMESPACES);
  const dir: 'ltr' | 'rtl' = localeLabels[locale as Locale]?.dir ?? 'ltr';

  return (
    <html lang={locale} dir={dir} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="font-sans antialiased bg-background text-foreground">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[10000] focus:rounded-lg focus:bg-[#FF5722] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:outline-none focus:ring-2 focus:ring-white"
        >
          {tCommon('skipToContent')}
        </a>
        <NextIntlClientProvider
          messages={scopedMessages}
          locale={locale}
          timeZone="UTC"
        >
          <Providers initialConfig={initialConfig}>
            <AuthGuard>
              <LayoutWithAds>
                {children}
              </LayoutWithAds>
            </AuthGuard>
          </Providers>
        </NextIntlClientProvider>
        <HtmlAttributionComment />
      </body>
    </html>
  );
}
