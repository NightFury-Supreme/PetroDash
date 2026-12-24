export function resolveCdnUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  const normalized = trimmed.startsWith('cdn/') ? `/${trimmed}` : trimmed;
  if (normalized.startsWith('/cdn/')) {
    const base = (process.env.NEXT_PUBLIC_API_BASE || '').replace(/\/+$/, '');
    return base ? `${base}${normalized}` : normalized;
  }
  return trimmed;
}
