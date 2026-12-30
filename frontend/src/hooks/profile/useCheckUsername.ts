'use client';

import { useState, useEffect, useRef } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';

export type UsernameAvailability = 'idle' | 'checking' | 'available' | 'taken' | 'error';

export function useCheckUsername(username: string, currentValue: string = '', isEditing: boolean = false, isValidFormat: boolean = true) {
  const trimmed = username.trim();
  const shouldCheck = isEditing && isValidFormat && Boolean(trimmed) && trimmed !== (currentValue || '').trim();
  const queryKey = shouldCheck ? trimmed : '';

  const [availability, setAvailability] = useState<UsernameAvailability>(() => (queryKey ? 'checking' : 'idle'));
  const [prevQueryKey, setPrevQueryKey] = useState(queryKey);
  if (prevQueryKey !== queryKey) {
    setPrevQueryKey(queryKey);
    setAvailability(queryKey ? 'checking' : 'idle');
  }

  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!queryKey) {
      return;
    }

    let active = true;
    const controller = new AbortController();
    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
        const base = process.env.NEXT_PUBLIC_API_BASE || '';
        const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
        const res = await fetchWithRetry(
          `${base}/api/auth/username?username=${encodeURIComponent(queryKey)}`,
          {
            headers,
            cache: 'no-store',
            signal: controller.signal,
          },
          0
        );
        if (!res.ok) {
          if (active) setAvailability('error');
          return;
        }
        const data: unknown = await res.json();
        const available =
          typeof data === 'object' &&
          data !== null &&
          'available' in data &&
          typeof (data as { available?: unknown }).available === 'boolean'
            ? (data as { available: boolean }).available
            : null;
        if (active) {
          setAvailability(available === null ? 'error' : (available ? 'available' : 'taken'));
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        console.error('Failed to check username availability:', err);
        if (active) setAvailability('error');
      }
    }, 600);

    return () => {
      active = false;
      controller.abort();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [queryKey]);

  return { availability, setAvailability };
}
