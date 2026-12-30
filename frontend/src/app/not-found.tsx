import './globals.css';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { pickNamespaces, NOT_FOUND_NAMESPACES } from '@/i18n/messageScopes';
import { RootNotFoundView } from '@/components/error';
import { ThemeScript } from '@/components/theme';

export default async function GlobalNotFound() {
  const messages = await getMessages({ locale: routing.defaultLocale });
  const scopedMessages = pickNamespaces(messages, NOT_FOUND_NAMESPACES);

  return (
    <html lang={routing.defaultLocale} dir="ltr" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans antialiased">
        <NextIntlClientProvider locale={routing.defaultLocale} messages={scopedMessages}>
          <RootNotFoundView />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
