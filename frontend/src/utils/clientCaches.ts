type CacheClearer = () => void;

const cacheClearers = new Set<CacheClearer>();

const SESSION_CLEAR_KEYS = [
  'is_banned',
  'ban_reason',
  'ban_until',
  'ban_username',
  'verify_email',
  'verify_code_sent',
  'verify_cooldown_until',
];

export function registerClientCache(clearer: CacheClearer): () => void {
  cacheClearers.add(clearer);
  return () => {
    cacheClearers.delete(clearer);
  };
}

export function clearAllClientCaches(): void {
  cacheClearers.forEach((clear) => {
    try {
      clear();
    } catch (err) {
      console.error('Failed to clear client cache:', err);
    }
  });

  if (typeof window === 'undefined') return;

  try {
    for (const key of SESSION_CLEAR_KEYS) {
      sessionStorage.removeItem(key);
    }
  } catch (err) {
    console.error('Failed to clear session storage keys:', err);
  }

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('earn_lv_')) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch (err) {
    console.error('Failed to clear transient local storage keys:', err);
  }

  const win = window as unknown as { __fetchDedup?: Map<string, Promise<Response>> };
  win.__fetchDedup?.clear();

  window.dispatchEvent(new CustomEvent('auth:logout'));
}
