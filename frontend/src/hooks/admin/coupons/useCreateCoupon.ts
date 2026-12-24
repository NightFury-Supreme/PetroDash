import { useState } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { useToast } from '@/components/ui/ToastProvider';
import { useTranslations } from 'next-intl';
import type { CreateCouponPayload } from '@/components/admin/coupons/types';

export function useCreateCoupon(onSuccess?: () => void) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { showSuccess, showError } = useToast();
  const t = useTranslations('Admin.coupons');
  const tErrorBackend = useTranslations('BackendErrors');

  const createCoupon = async (payload: CreateCouponPayload) => {
    try {
      setSaving(true);
      setError(null);
      const token = localStorage.getItem('auth_token');

      const toIso = (val?: string | null) => {
        if (!val) return null;
        const parsed = new Date(val);
        if (Number.isNaN(parsed.getTime())) throw new Error('ERR_VALIDATION_FAILED');
        return parsed.toISOString();
      };

      const body = {
        code: payload.code.trim().toUpperCase(),
        type: payload.type,
        value: Number(payload.value),
        validFrom: toIso(payload.validFrom),
        validUntil: toIso(payload.validUntil),
        maxRedemptions: Number(payload.maxRedemptions || 0),
        appliesToPlanIds: payload.appliesToPlanIds || [],
        enabled: payload.enabled,
      };

      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/coupons`, {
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
        const errMsg = tErrorBackend.has(errKey) ? tErrorBackend(errKey) : errKey;
        setError(errMsg);
        showError(errMsg);
        return false;
      }

      showSuccess(t('successCreated'));
      onSuccess?.();
      return true;
    } catch (e: unknown) {
      const rawMsg = e instanceof Error ? e.message : 'ERR_INTERNAL_SERVER_ERROR';
      const errMsg = tErrorBackend.has(rawMsg) ? tErrorBackend(rawMsg) : rawMsg;
      setError(errMsg);
      showError(errMsg);
      return false;
    } finally {
      setSaving(false);
    }
  };

  return { createCoupon, saving, error, setError };
}
