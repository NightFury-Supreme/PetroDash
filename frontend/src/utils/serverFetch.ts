import { cache } from 'react';
import { normalizeConfigPayload, type AppConfig, type RawConfigPayload } from './configTypes';
import type { LegalResponse } from '@/components/legal/types';

export function getInternalApiBase(): string {
  return (process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_BASE || 'http://127.0.0.1:4000').replace(/\/+$/, '');
}

export const fetchServerPublicConfig = cache(async (): Promise<AppConfig | null> => {
  try {
    const res = await fetch(`${getInternalApiBase()}/api/config`, {
      next: { revalidate: 30 },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as RawConfigPayload | null;
    if (!data || typeof data !== 'object') return null;
    return normalizeConfigPayload(data);
  } catch (err) {
    console.warn('Server config fetch failed:', err instanceof Error ? err.message : err);
    return null;
  }
});

export async function fetchServerLegalDocument(
  type: 'terms' | 'privacy',
  locale: string
): Promise<LegalResponse | null> {
  try {
    const url = `${getInternalApiBase()}/api/legal/${type}?locale=${encodeURIComponent(locale)}`;
    const res = await fetch(url, {
      next: { revalidate: 30 },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as LegalResponse | null;
    if (!data || typeof data !== 'object' || typeof data.content !== 'string') return null;
    return data;
  } catch (err) {
    console.warn('Server legal document fetch failed:', err instanceof Error ? err.message : err);
    return null;
  }
}
