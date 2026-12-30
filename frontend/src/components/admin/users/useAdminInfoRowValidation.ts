import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

interface UseAdminInfoRowValidationParams {
  field?: string;
  editing?: boolean;
  draft?: unknown;
  value: React.ReactNode;
  onCheckUsername?: (username: string, signal?: AbortSignal) => Promise<{ available: boolean }>;
}

export function useAdminInfoRowValidation({
  field,
  editing,
  draft,
  value,
  onCheckUsername,
}: UseAdminInfoRowValidationParams) {
  const t = useTranslations('admin.users');
  const [usernameCheckResult, setUsernameCheckResult] = useState<{
    key: string;
    status: 'available' | 'taken' | 'error';
  } | null>(null);
  const [prevEditing, setPrevEditing] = useState(editing);

  if (prevEditing !== editing) {
    setPrevEditing(editing);
    if (!editing) {
      setUsernameCheckResult(null);
    }
  }

  const usernameVal = typeof draft === 'string' ? draft : '';
  const firstNameVal =
    typeof draft === 'object' && draft !== null && 'first' in draft
      ? String((draft as { first?: unknown }).first ?? '')
      : '';
  const lastNameVal =
    typeof draft === 'object' && draft !== null && 'last' in draft
      ? String((draft as { last?: unknown }).last ?? '')
      : '';
  const isUnchanged =
    typeof draft === 'string'
      ? draft.trim() === (typeof value === 'string' ? value : '')
      : false;

  const formatValid: { valid: boolean; message: string } | null =
    field === 'username' && editing
      ? (() => {
          if (!usernameVal.trim()) return { valid: false, message: t('usernameEmpty') };
          if (usernameVal.trim().length < 3) return { valid: false, message: t('usernameMin') };
          if (usernameVal.trim().length > 30) return { valid: false, message: t('usernameMax') };
          if (!/^[a-zA-Z0-9_-]+$/.test(usernameVal.trim())) {
            return { valid: false, message: t('usernameRegex') };
          }
          return { valid: true, message: '' };
        })()
      : field === 'name' && editing
        ? (() => {
            if (!firstNameVal.trim()) return { valid: false, message: t('firstNameReq') };
            if (!lastNameVal.trim()) return { valid: false, message: t('lastNameReq') };
            return { valid: true, message: t('nameLooksGood') };
          })()
        : null;

  const trimmedUsername = usernameVal.trim();
  const shouldCheckUsername =
    field === 'username' &&
    Boolean(editing) &&
    Boolean(formatValid?.valid) &&
    trimmedUsername !== (typeof value === 'string' ? value : '');

  const usernameAvail: 'idle' | 'checking' | 'available' | 'taken' | 'error' =
    !shouldCheckUsername
      ? 'idle'
      : usernameCheckResult?.key === trimmedUsername
        ? usernameCheckResult.status
        : 'checking';

  useEffect(() => {
    if (!shouldCheckUsername) return;
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        if (onCheckUsername) {
          const data = await onCheckUsername(trimmedUsername, controller.signal);
          if (active) {
            setUsernameCheckResult({
              key: trimmedUsername,
              status: typeof data?.available === 'boolean'
                ? (data.available ? 'available' : 'taken')
                : 'error',
            });
          }
        } else if (active) {
          setUsernameCheckResult({ key: trimmedUsername, status: 'available' });
        }
      } catch {
        if (controller.signal.aborted) return;
        if (active) {
          setUsernameCheckResult({ key: trimmedUsername, status: 'error' });
        }
      }
    }, 600);
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [shouldCheckUsername, trimmedUsername, onCheckUsername]);

  const validation: { valid: boolean; message: string } | null =
    field === 'username' && editing
      ? (() => {
          if (!formatValid?.valid) return formatValid;
          if (usernameAvail === 'checking') return { valid: true, message: t('checkingAvail') };
          if (usernameAvail === 'taken') return { valid: false, message: t('usernameTaken') };
          if (usernameAvail === 'available') return { valid: true, message: t('usernameAvail') };
          if (usernameAvail === 'error') return { valid: false, message: t('errorCheckingAvail') };
          return { valid: true, message: '' };
        })()
      : formatValid;

  const canSave = isUnchanged
    ? false
    : field === 'username'
      ? Boolean(formatValid?.valid && usernameAvail === 'available')
      : (validation?.valid ?? true);

  return { usernameAvail, validation, canSave };
}
