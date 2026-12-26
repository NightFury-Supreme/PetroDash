'use client';

import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { Toast } from './Toast';

type ToastContextType = {
  showError: (message: string) => void;
  showSuccess: (message: string) => void;
};

const ToastContext = createContext<ToastContextType | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<{ message: string; type: 'error' | 'success'; id: number } | null>(null);
  const nextIdRef = useRef(1);
  const tError = useTranslations('ErrorState');
  const tBackendErrors = useTranslations('BackendErrors');
  const tGlobalErrors = useTranslations('GlobalErrors');
  const tCommon = useTranslations('Common');

  const pushToast = useCallback((message: string, type: 'error' | 'success') => {
    const id = nextIdRef.current++;
    setToast({ message, type, id });
  }, []);

  const showError = useCallback((rawMessage: string) => {
    if (!rawMessage || typeof rawMessage !== 'string') {
      pushToast(tCommon('somethingWentWrong'), 'error');
      return;
    }

    const trimmed = rawMessage.trim();

    if (trimmed === 'ERR_ACCOUNT_BANNED' || trimmed.includes('ERR_ACCOUNT_BANNED')) {
      const msg = tBackendErrors.has('ERR_ACCOUNT_BANNED')
        ? tBackendErrors('ERR_ACCOUNT_BANNED')
        : trimmed;
      pushToast(msg, 'error');

      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem('is_banned', 'true');
        } catch (err) {
          console.warn('Failed to persist ban marker:', err);
        }
        window.dispatchEvent(new CustomEvent('account:banned'));
      }
      return;
    }

    let displayMessage = trimmed;
    if (tBackendErrors.has(trimmed)) {
      displayMessage = tBackendErrors(trimmed);
    } else if (tGlobalErrors.has(trimmed)) {
      displayMessage = tGlobalErrors(trimmed);
    } else if (tError.has(trimmed)) {
      displayMessage = tError(trimmed);
    }

    pushToast(displayMessage, 'error');
  }, [pushToast, tError, tBackendErrors, tGlobalErrors, tCommon]);

  const showSuccess = useCallback((message: string) => {
    pushToast(message, 'success');
  }, [pushToast]);

  return (
    <ToastContext.Provider value={{ showError, showSuccess }}>
      {children}
      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onDismiss={() => setToast((current) => (current?.id === toast.id ? null : current))}
        />
      )}
    </ToastContext.Provider>
  );
}

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
};
