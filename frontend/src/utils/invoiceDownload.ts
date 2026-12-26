import { fetchWithRetry } from './fetchWithRetry';
import { extractApiErrorCode } from './api/parseApiError';

export async function downloadInvoicePdf(invoiceId: string, isAdmin: boolean = false): Promise<void> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  if (!token) throw new Error('ERR_UNAUTHORIZED');

  const safeId = encodeURIComponent(invoiceId);
  const API_BASE = process.env.NEXT_PUBLIC_API_BASE || '';
  const endpoint = isAdmin
    ? `${API_BASE}/api/admin/payments/${safeId}/invoice`
    : `${API_BASE}/api/payments/${safeId}/invoice`;

  const r = await fetchWithRetry(endpoint, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!r.ok) {
    const d = await r.json().catch((err) => {
      console.error('Failed to parse invoice error response:', err);
      return {};
    });
    throw new Error(extractApiErrorCode(d, 'ERR_INVOICE_FAILED'));
  }

  const blob = await r.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `invoice-${invoiceId}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => {
    window.URL.revokeObjectURL(url);
  }, 1000);
}
