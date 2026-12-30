'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { HeadingItem } from './legalMarkdownUtils';

export function useLegalScrollSpy(headings: HeadingItem[], resetKey: string) {
  const [activeHeading, setActiveHeading] = useState<string>('');
  const [prevResetKey, setPrevResetKey] = useState<string>(resetKey);
  const scrollLockRef = useRef<number>(0);

  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey);
    setActiveHeading('');
  }

  const selectHeading = useCallback((id: string) => {
    scrollLockRef.current = Date.now() + 750;
    setActiveHeading(id);
  }, []);

  useEffect(() => {
    scrollLockRef.current = 0;
  }, [resetKey]);

  useEffect(() => {
    if (headings.length === 0) return;
    let rafId: number | null = null;

    const syncActive = () => {
      rafId = null;
      if (Date.now() < scrollLockRef.current) return;
      const nearBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40;
      if (nearBottom) {
        setActiveHeading(headings[headings.length - 1].id);
        return;
      }
      let current = headings[0].id;
      for (const h of headings) {
        const el = document.getElementById(h.id);
        if (el && el.getBoundingClientRect().top <= 140) {
          current = h.id;
        } else {
          break;
        }
      }
      setActiveHeading(current);
    };

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(syncActive);
    };

    syncActive();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [headings]);

  return { activeHeading, selectHeading };
}
