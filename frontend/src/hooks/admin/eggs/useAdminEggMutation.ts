'use client';

import { useState, useCallback, useEffect } from 'react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import type { EggFormState, EnvVar, PlanOption } from '@/components/admin/eggs/types';

const INITIAL_FORM_STATE: EggFormState = {
  name: '',
  category: '',
  icon: '',
  pterodactylEggId: '',
  pterodactylNestId: '',
  recommended: false,
  hourlyRate: '0',
  description: '',
  allowedPlans: [],
};

export function useAdminEggMutation(eggId?: string | null, options: { enabled?: boolean } = {}) {
  const enabled = options.enabled ?? true;
  const [form, setForm] = useState<EggFormState>(INITIAL_FORM_STATE);
  const [env, setEnv] = useState<EnvVar[]>([]);
  const [loadingEgg, setLoadingEgg] = useState(Boolean(eggId));
  const [submitting, setSubmitting] = useState(false);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [serversCount, setServersCount] = useState<number>(0);

  const [prevEggId, setPrevEggId] = useState(eggId);
  if (prevEggId !== eggId) {
    setPrevEggId(eggId);
    setLoadingEgg(Boolean(eggId));
    setError(null);
  }

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const token = localStorage.getItem('auth_token');
    fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/plans`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => r.json())
      .then((d) => {
        if (active) setPlans(Array.isArray(d?.plans) ? d.plans : Array.isArray(d) ? d : []);
      })
      .catch((err) => {
        console.error('Failed to load plans for egg form:', err);
      })
      .finally(() => {
        if (active) setLoadingPlans(false);
      });
    return () => {
      active = false;
    };
  }, [enabled]);

  const fetchEggData = useCallback(async (id: string) => {
    const token = localStorage.getItem('auth_token');
    const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/eggs/${encodeURIComponent(id)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      timeoutMs: 15000,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(extractApiErrorCode(data, 'ERR_EGG_NOT_FOUND'));
    }
    return data;
  }, []);

  const applyEggData = useCallback((data: Record<string, unknown>) => {
    setForm({
      name: typeof data.name === 'string' ? data.name : '',
      category: typeof data.category === 'string' ? data.category : '',
      icon: typeof data.icon === 'string' ? data.icon : '',
      pterodactylEggId: data.pterodactylEggId?.toString() || '',
      pterodactylNestId: data.pterodactylNestId?.toString() || '',
      recommended: Boolean(data.recommended),
      hourlyRate: String(data.hourlyRate ?? '0'),
      description: typeof data.description === 'string' ? data.description : '',
      allowedPlans: Array.isArray(data.allowedPlans) ? (data.allowedPlans as string[]) : [],
    });
    setEnv(Array.isArray(data.env) ? (data.env as EnvVar[]) : []);
    setServersCount(typeof data.serversCount === 'number' ? data.serversCount : 0);
  }, []);

  const loadEgg = useCallback(async (id: string) => {
    setLoadingEgg(true);
    setError(null);
    try {
      const data = await fetchEggData(id);
      applyEggData(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'ERR_EGG_NOT_FOUND');
    } finally {
      setLoadingEgg(false);
    }
  }, [fetchEggData, applyEggData]);

  useEffect(() => {
    if (!enabled || !eggId) return;
    let active = true;
    fetchEggData(eggId)
      .then((data) => {
        if (active) applyEggData(data);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'ERR_EGG_NOT_FOUND');
      })
      .finally(() => {
        if (active) setLoadingEgg(false);
      });
    return () => {
      active = false;
    };
  }, [enabled, eggId, fetchEggData, applyEggData]);

  const uploadIconFile = async (file: File, previousIcon?: string): Promise<string> => {
    setUploadingIcon(true);
    try {
      const token = localStorage.getItem('auth_token');
      const fd = new FormData();
      fd.append('icon', file);

      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/upload/icon`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(extractApiErrorCode(errData, 'ERR_ICON_UPLOAD_FAILED'));
      }

      const data = await res.json();
      const filePath = data.filePath;

      if (previousIcon && previousIcon !== 'pending') {
        fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/upload/icon`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ filePath: previousIcon }),
        }).catch((err) => {
          console.error('Failed to delete previous egg icon:', err);
        });
      }

      return filePath;
    } finally {
      setUploadingIcon(false);
    }
  };

  const createEgg = async (pendingFile?: File | null): Promise<void> => {
    setSubmitting(true);
    setError(null);
    try {
      let finalIcon = form.icon;
      if (pendingFile) {
        finalIcon = await uploadIconFile(pendingFile, form.icon);
      }

      if (!finalIcon || finalIcon === 'pending') {
        throw new Error('ERR_EGG_VALIDATION_FAILED');
      }

      const token = localStorage.getItem('auth_token');
      const payload = {
        ...form,
        icon: finalIcon,
        hourlyRate: Math.max(0, Number(form.hourlyRate || 0)),
        pterodactylEggId: Number(form.pterodactylEggId || 0),
        pterodactylNestId: Number(form.pterodactylNestId || 0),
        env: env.filter((v) => v.key.trim()),
      };

      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/eggs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
        timeoutMs: 15000,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiErrorCode(data, 'ERR_EGG_VALIDATION_FAILED'));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ERR_INTERNAL_SERVER';
      setError(msg);
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  const updateEgg = async (targetId: string, pendingFile?: File | null): Promise<void> => {
    setSubmitting(true);
    setError(null);
    try {
      let finalIcon = form.icon;
      if (pendingFile) {
        finalIcon = await uploadIconFile(pendingFile, form.icon);
      }

      const token = localStorage.getItem('auth_token');
      const payload = {
        ...form,
        icon: finalIcon,
        hourlyRate: Math.max(0, Number(form.hourlyRate || 0)),
        pterodactylEggId: Number(form.pterodactylEggId || 0),
        pterodactylNestId: Number(form.pterodactylNestId || 0),
        env: env.filter((v) => v.key.trim()),
      };

      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/eggs/${encodeURIComponent(targetId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
        timeoutMs: 15000,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiErrorCode(data, 'ERR_EGG_VALIDATION_FAILED'));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ERR_INTERNAL_SERVER';
      setError(msg);
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  const deleteEgg = async (targetId: string): Promise<void> => {
    setSubmitting(true);
    setError(null);
    try {
      const token = localStorage.getItem('auth_token');
      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/eggs/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiErrorCode(data, 'ERR_EGG_NOT_FOUND'));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ERR_INTERNAL_SERVER';
      setError(msg);
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = useCallback(() => {
    setForm(INITIAL_FORM_STATE);
    setEnv([]);
    setError(null);
  }, []);

  return {
    form,
    setForm,
    env,
    setEnv,
    loadingEgg,
    submitting,
    uploadingIcon,
    plans,
    loadingPlans,
    error,
    setError,
    serversCount,
    createEgg,
    updateEgg,
    deleteEgg,
    uploadIconFile,
    loadEgg,
    resetForm,
  };
}

