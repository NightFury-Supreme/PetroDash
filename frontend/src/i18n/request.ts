import { getRequestConfig } from 'next-intl/server';
import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  let locale = await requestLocale;
  if (!locale || !(routing.locales as readonly string[]).includes(locale)) {
    locale = routing.defaultLocale;
  }

  return {
    locale,
    now: new Date(),
    timeZone: 'UTC',
    messages: (await import(`../../messages/${locale}.json`)).default,
    onError(error) {
      if (error.code === 'MISSING_MESSAGE') {
        return;
      }
      console.error('next-intl error:', error);
    },
    getMessageFallback({ key }) {
      const parts = key.split('.');
      return parts[parts.length - 1];
    },
  };
});
