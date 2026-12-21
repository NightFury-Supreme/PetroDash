export function createApiUrl(path: `/api/${string}`): URL {
  const base = (process.env.NEXT_PUBLIC_API_BASE || '').trim().replace(/\/+$/, '');
  return new URL(`${base}${path}`, window.location.origin);
}
