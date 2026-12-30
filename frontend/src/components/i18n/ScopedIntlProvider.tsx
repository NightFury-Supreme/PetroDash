import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import { pickNamespaces } from '@/i18n/messageScopes';

export async function ScopedIntlProvider({
  namespaces,
  children,
}: {
  namespaces?: readonly string[];
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const messages = await getMessages({ locale });
  const scoped = namespaces ? pickNamespaces(messages, namespaces) : messages;

  return (
    <NextIntlClientProvider messages={scoped} locale={locale} timeZone="UTC">
      {children}
    </NextIntlClientProvider>
  );
}
