import type { NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

const handle = createMiddleware(routing);

export function proxy(request: NextRequest) {
  const response = handle(request);
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  const isHttps = proto === 'https' || request.nextUrl.protocol === 'https:';
  if (isHttps) {
    const localeCookie = response.cookies.get('NEXT_LOCALE');
    if (localeCookie && !localeCookie.secure) {
      response.cookies.set(localeCookie.name, localeCookie.value, {
        ...localeCookie,
        secure: true,
      });
    }
  }
  return response;
}

export default proxy;

export const config = {
  matcher: [
    '/',
    '/(en|es|fr|de|pt|it|nl|pl|ru|tr|ar|hi|th|vi|id|zh|ja|ko)/:path*',
    '/((?!api|cdn|_next|_vercel|.*\\..*).*)',
  ],
};
