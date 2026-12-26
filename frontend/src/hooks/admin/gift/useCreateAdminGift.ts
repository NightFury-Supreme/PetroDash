import { useState } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { useToast } from '@/components/ui/ToastProvider';
import { useTranslations } from 'next-intl';
import { invalidateAdminGiftsCache } from './useAdminGift';

export interface CreateGiftPayload {
  code: string;
  description: string;
  maxRedemptions: number;
  validFrom: string | null;
  validUntil: string | null;
  enabled: boolean;
  coins: number;
  cpuPercent: number;
  memoryMb: number;
  diskMb: number;
  serverSlots: number;
}

export function useCreateAdminGift(onSuccess?: () => void) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { showSuccess, showError } = useToast();
  const t = useTranslations('Admin.gifts');
  const tErrorBackend = useTranslations('BackendErrors');

  const createGift = async (payload: CreateGiftPayload, options?: { coinsOnly?: boolean }) => {
    try {
      setSaving(true);
      setError(null);
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      const resources = options?.coinsOnly
        ? { cpuPercent: 0, memoryMb: 0, diskMb: 0, serverSlots: 0 }
        : {
            cpuPercent: Number(payload.cpuPercent),
            memoryMb: Number(payload.memoryMb),
            diskMb: Number(payload.diskMb),
            serverSlots: Number(payload.serverSlots),
          };

      const body = {
        code: payload.code.trim().toUpperCase(),
        description: payload.description,
        enabled: payload.enabled,
        maxRedemptions: Number(payload.maxRedemptions),
        validFrom: payload.validFrom ? new Date(payload.validFrom).toISOString() : null,
        validUntil: payload.validUntil ? new Date(payload.validUntil).toISOString() : null,
        rewards: {
          coins: Number(payload.coins),
          resources,
        },
      };

      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/gifts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const errKey = extractApiErrorCode(data, 'ERR_INTERNAL_SERVER_ERROR');
        const translated = tErrorBackend.has(errKey) ? tErrorBackend(errKey) : errKey;
        setError(translated);
        showError(translated);
        return false;
      }

      invalidateAdminGiftsCache();
      showSuccess(t('successCreated'));
      onSuccess?.();
      return true;
    } catch (e: unknown) {
      const errKey = e instanceof Error ? e.message : 'ERR_INTERNAL_SERVER_ERROR';
      const translated = tErrorBackend.has(errKey) ? tErrorBackend(errKey) : errKey;
      setError(translated);
      showError(translated);
      return false;
    } finally {
      setSaving(false);
    }
  };

  return { createGift, saving, error, setError };
}
