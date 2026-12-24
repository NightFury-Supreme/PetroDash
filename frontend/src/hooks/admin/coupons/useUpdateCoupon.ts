import { useState } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { useToast } from '@/components/ui/ToastProvider';
import { useTranslations } from 'next-intl';
import type { UpdateCouponPayload } from '@/components/admin/coupons/types';

export function useUpdateCoupon(onSuccess?: () => void) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { showSuccess, showError } = useToast();
  const t = useTranslations('Admin.coupons');
  const tErrorBackend = useTranslations('BackendErrors');

  const updateCoupon = async (couponId: string, payload: UpdateCouponPayload) => {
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

      const body: Record<string, unknown> = {};
      if (payload.code !== undefined) body.code = payload.code.trim().toUpperCase();
      if (payload.type !== undefined) body.type = payload.type;
      if (payload.value !== undefined) body.value = Number(payload.value);
      if (payload.validFrom !== undefined) body.validFrom = toIso(payload.validFrom);
      if (payload.validUntil !== undefined) body.validUntil = toIso(payload.validUntil);
      if (payload.maxRedemptions !== undefined) body.maxRedemptions = Number(payload.maxRedemptions);
      if (payload.appliesToPlanIds !== undefined) body.appliesToPlanIds = payload.appliesToPlanIds;
      if (payload.enabled !== undefined) body.enabled = payload.enabled;

      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/coupons/${couponId}`, {
        method: 'PUT',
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

      showSuccess(t('successUpdated'));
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

  return { updateCoupon, saving, error, setError };
}
