import './globals.css';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { RootNotFoundView } from '@/components/error';
import { THEME_INIT_SCRIPT } from '@/components/theme';

export default async function GlobalNotFound() {
  const messages = await getMessages({ locale: routing.defaultLocale });

  return (
    <html lang={routing.defaultLocale} dir="ltr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans antialiased">
        <NextIntlClientProvider locale={routing.defaultLocale} messages={messages}>
          <RootNotFoundView />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
