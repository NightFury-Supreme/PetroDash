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
    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
        const base = process.env.NEXT_PUBLIC_API_BASE || '';
        const res = await fetchWithRetry(
          `${base}/api/auth/username?username=${encodeURIComponent(queryKey)}`,
          { headers: { Authorization: `Bearer ${token || ''}` } }
        );
        const data = await res.json();
        if (active) setAvailability(data.available ? 'available' : 'taken');
      } catch (err) {
        console.error('Failed to check username availability:', err);
        if (active) setAvailability('error');
      }
    }, 600);

    return () => {
      active = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [queryKey]);

  return { availability, setAvailability };
}
