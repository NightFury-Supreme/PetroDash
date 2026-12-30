import { fetchWithRetry } from "@/utils/fetchWithRetry";

export const adminUsersApi = {
  checkUsername: async (username: string, token: string, signal?: AbortSignal): Promise<{ available: boolean }> => {
    const res = await fetchWithRetry(
      `${process.env.NEXT_PUBLIC_API_BASE || ''}/api/auth/username?username=${encodeURIComponent(username)}`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        cache: 'no-store',
        signal,
      },
      0
    );
    if (!res.ok) {
      throw new Error('ERR_USERNAME_CHECK_FAILED');
    }
    const data: unknown = await res.json();
    if (
      typeof data !== 'object' ||
      data === null ||
      !('available' in data) ||
      typeof (data as { available?: unknown }).available !== 'boolean'
    ) {
      throw new Error('ERR_USERNAME_CHECK_FAILED');
    }
    return { available: (data as { available: boolean }).available };
  },
  updateUser: async (userId: string, payload: Record<string, unknown>, token: string) => {
    const r = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload)
    });
    return { res: r, data: await r.json() };
  },
  addPlan: async (userId: string, payload: Record<string, unknown>, token: string) => {
    const r = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/users/${encodeURIComponent(userId)}/plans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload)
    });
    return { res: r, data: await r.json() };
  },
  removePlan: async (userId: string, planId: string, token: string) => {
    const r = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/users/${encodeURIComponent(userId)}/plans/${encodeURIComponent(planId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    return r;
  },
  removePlanInstance: async (userId: string, instanceId: string, token: string) => {
    const r = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/users/${encodeURIComponent(userId)}/plans/instance/${encodeURIComponent(instanceId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    return r;
  },
  subscriptionAction: async (subscriptionId: string, action: 'pause' | 'resume' | 'cancel', token: string) => {
    const r = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/subscriptions/${encodeURIComponent(subscriptionId)}/${action}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    });
    return { res: r, data: await r.json().catch(() => ({})) };
  },
  downloadInvoice: async (id: string, token: string) => {
    const r = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/payments/${encodeURIComponent(id)}/invoice`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error("ERR_INVOICE_FAILED");
    return r.blob();
  },
  banUser: async (userId: string, payload: Record<string, unknown>, token: string) => {
    const r = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/users/${encodeURIComponent(userId)}/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload)
    });
    return r;
  },
  deleteServer: async (serverId: string, token: string) => {
    const r = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/servers/${encodeURIComponent(serverId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    return { res: r, data: await r.json().catch(() => ({})) };
  },
  deleteUser: async (userId: string, token: string) => {
    const r = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    return { res: r, data: await r.json().catch(() => ({})) };
  },
  updateReferralCode: async (userId: string, referralCode: string, token: string) => {
    const r = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ referralCode })
    });
    return { res: r, data: await r.json().catch(() => ({})) };
  },
  getUserActivity: async (userId: string, page: number, limit: number, token: string) => {
    const r = await fetchWithRetry(
      `${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/users/${encodeURIComponent(userId)}/activity?page=${page}&limit=${limit}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return { res: r, data: await r.json().catch(() => ({})) };
  },
  uploadAvatar: async (userId: string, file: File, token: string) => {
    const formData = new FormData();
    formData.append('avatar', file);
    const r = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/users/${encodeURIComponent(userId)}/picture/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    return { res: r, data: await r.json().catch(() => ({})) };
  },
  resetAvatar: async (userId: string, token: string) => {
    const r = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/users/${encodeURIComponent(userId)}/picture`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    return { res: r, data: await r.json().catch(() => ({})) };
  },
};
