const SAFE_PROTOCOLS = new Set(['https:', 'http:']);

export function isSafeHttpUrl(raw: string | null | undefined, allowRelative = false): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || /[\x00-\x1F\x7F]/.test(trimmed)) return false;
  if (allowRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return !trimmed.includes('\\');
  }
  try {
    const parsed = new URL(trimmed);
    return SAFE_PROTOCOLS.has(parsed.protocol);
  } catch {
    return false;
  }
}

export function getSafeHttpUrl(raw: string | null | undefined, allowRelative = false): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return isSafeHttpUrl(trimmed, allowRelative) ? trimmed : null;
}

export function openSafeExternalUrl(raw: string | null | undefined): boolean {
  const safe = getSafeHttpUrl(raw, false);
  if (!safe || typeof window === 'undefined') return false;
  const win = window.open(safe, '_blank', 'noopener,noreferrer');
  if (win) win.opener = null;
  return true;
}
