import { useState } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { useToast } from '@/components/ui/ToastProvider';
import { useTranslations } from 'next-intl';

export function useDeleteCoupon(onSuccess?: () => void) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { showSuccess, showError } = useToast();
  const t = useTranslations('Admin.coupons');
  const tErrorBackend = useTranslations('BackendErrors');

  const deleteCoupon = async (couponId: string, options?: { silentError?: boolean }) => {
    try {
      setDeleting(true);
      setError(null);
      const token = localStorage.getItem('auth_token');

      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/coupons/${couponId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errKey = extractApiErrorCode(data, 'ERR_INTERNAL_SERVER_ERROR');
        const errMsg = tErrorBackend.has(errKey) ? tErrorBackend(errKey) : errKey;
        setError(errMsg);
        if (!options?.silentError) showError(errMsg);
        return { ok: false, error: errMsg };
      }

      showSuccess(t('successDeleted'));
      onSuccess?.();
      return { ok: true };
    } catch (e: unknown) {
      const rawMsg = e instanceof Error ? e.message : 'ERR_INTERNAL_SERVER_ERROR';
      const errMsg = tErrorBackend.has(rawMsg) ? tErrorBackend(rawMsg) : rawMsg;
      setError(errMsg);
      if (!options?.silentError) showError(errMsg);
      return { ok: false, error: errMsg };
    } finally {
      setDeleting(false);
    }
  };

  return { deleteCoupon, deleting, error };
}
