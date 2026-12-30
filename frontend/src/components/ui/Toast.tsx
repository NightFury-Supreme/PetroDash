'use client';

import React, { useEffect, useRef, useState } from 'react';
import { XCircle, CheckCircle2, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

type ToastType = 'error' | 'success';

interface ToastProps {
  message: string;
  type?: ToastType;
  duration?: number;
  onDismiss: () => void;
}

export function Toast({ message, type = 'error', duration = 3500, onDismiss }: ToastProps) {
  const [visible, setVisible] = useState(false);
  const tCommon = useTranslations('Common');
  const dismissTimerRef = useRef<number | null>(null);
  const closingRef = useRef(false);
  const onDismissRef = useRef(onDismiss);
  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  const triggerClose = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    setVisible(false);
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (dismissTimerRef.current !== null) window.clearTimeout(dismissTimerRef.current);
    dismissTimerRef.current = window.setTimeout(() => onDismissRef.current(), reduced ? 0 : 230);
  };

  useEffect(() => {
    let innerRaf: number | null = null;
    const outerRaf = window.requestAnimationFrame(() => {
      innerRaf = window.requestAnimationFrame(() => setVisible(true));
    });
    const hideTimer = window.setTimeout(() => {
      triggerClose();
    }, duration);

    return () => {
      window.cancelAnimationFrame(outerRaf);
      if (innerRaf !== null) window.cancelAnimationFrame(innerRaf);
      window.clearTimeout(hideTimer);
      if (dismissTimerRef.current !== null) window.clearTimeout(dismissTimerRef.current);
    };
  }, [duration]);

  const isError = type === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className={`fixed top-4 left-1/2 -translate-x-1/2 z-[9999] w-[calc(100%-2rem)] max-w-lg pointer-events-none transition-[transform,translate,opacity] duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform transform-gpu motion-reduce:transition-none ${
        visible ? 'translate-y-0 opacity-100' : '-translate-y-4 opacity-0'
      }`}
    >
      <div
        className={`pointer-events-auto w-full flex items-center justify-between rounded-xl border px-4 py-3 sm:px-5 ${
          isError
            ? 'bg-[#5f1313] text-[#ffbaba] border-[#8c1c1c]'
            : 'bg-[#10B981] text-white border-[#059669]'
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          {isError ? (
            <XCircle size={18} className="shrink-0 opacity-90" />
          ) : (
            <CheckCircle2 size={18} className="shrink-0 opacity-90" />
          )}
          <span className="text-[13px] sm:text-sm font-medium leading-tight break-words">{message}</span>
        </div>
        <button
          type="button"
          onClick={triggerClose}
          aria-label={tCommon('close')}
          className="ms-4 shrink-0 rounded p-1 opacity-70 transition-colors hover:bg-black/15 hover:opacity-100"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
