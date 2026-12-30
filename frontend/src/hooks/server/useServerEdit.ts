import { useTranslations } from 'next-intl';
import { fetchWithRetry } from "@/utils/fetchWithRetry";
import { fetchCurrentUser } from "@/utils/userCache";
import { useBillingConfig } from "@/hooks/billing";
import { calculateRateBreakdown, calculateMinimumStartCharge, roundCoins } from "@/utils/billing";
import { extractApiErrorCode } from "@/utils/api/parseApiError";
import { createApiUrl } from "@/utils/api/createApiUrl";
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter } from '@/i18n/routing';

import type {
  ResourceLimits,
  ServerEditData,
  UserLimits,
  ServerEditFormData,
  Violations,
  UseServerEditReturn,
} from './types';
import {
  MIN_SERVER_LIMITS,
  calculateRemainingEditResources,
  calculateResourceExceeds,
  calculateClientMinViolations,
} from './serverCalc';

export type {
  ResourceLimits,
  ServerEditData,
  UserLimits,
  ServerEditFormData,
  Violations,
  UseServerEditReturn,
};

export function useServerEdit(serverId: string, options: { enabled?: boolean } = {}): UseServerEditReturn {
  const enabled = options.enabled ?? true;
  const resolvedServerId = Array.isArray(serverId) ? (serverId[0] || '') : (typeof serverId === 'string' ? serverId.trim() : '');
  const tError = useTranslations('GlobalErrors');
  const tErrorBackend = useTranslations('BackendErrors');
  const router = useRouter();

  const [loading, setLoading] = useState(Boolean(resolvedServerId));
  const loadedServerIdRef = useRef<string | null>(null);
  const [server, setServer] = useState<ServerEditData | null>(null);
  const [userLimits, setUserLimits] = useState<UserLimits | null>(null);
  const [usage, setUsage] = useState<ResourceLimits>({
    diskMb: 0, memoryMb: 0, cpuPercent: 0, backups: 0, databases: 0, allocations: 0
  });
  const [form, setForm] = useState<ServerEditFormData>({
    name: '', diskMb: 0, memoryMb: 0, cpuPercent: 0, backups: 0, databases: 0, allocations: 0
  });
  const [violations, setViolations] = useState<Violations>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [coins, setCoins] = useState<number>(0);
  const { config: billingConfig } = useBillingConfig();

  const translateError = useCallback((raw: string) => {
    if (tErrorBackend.has(raw)) return tErrorBackend(raw);
    if (tError.has(raw)) return tError(raw);
    return raw;
  }, [tError, tErrorBackend]);

  const loadData = useCallback(async () => {
    try {
      const token = localStorage.getItem('auth_token');
      if (!token) {
        const redirect = typeof window !== 'undefined' ? (window.location.pathname + window.location.search) : '/dashboard';
        router.replace(`/login?redirect=${encodeURIComponent(redirect)}`);
        return;
      }

      setLoading(true);
      setError(null);

      const safeServerId = encodeURIComponent(resolvedServerId);
      const headers = { Authorization: `Bearer ${token}` };
      const [me, usageResponse, serverResponse] = await Promise.all([
        fetchCurrentUser(),
        fetchWithRetry(createApiUrl('/api/servers/usage').toString(), { headers }),
        fetchWithRetry(createApiUrl(`/api/servers/${safeServerId}`).toString(), { headers })
      ]);

      if (!me) throw new Error('ERR_USER_NOT_FOUND');
      if (!usageResponse.ok) {
        const d = await usageResponse.json().catch((err) => {
          console.error('Failed to parse usage error response:', err);
          return {};
        });
        throw new Error(extractApiErrorCode(d, 'failedToLoadUsageData'));
      }
      if (!serverResponse.ok) {
        const d = await serverResponse.json().catch((err) => {
          console.error('Failed to parse server error response:', err);
          return {};
        });
        throw new Error(extractApiErrorCode(d, 'ERR_SERVER_NOT_FOUND'));
      }

      const [usageData, serverData] = await Promise.all([
        usageResponse.json(),
        serverResponse.json()
      ]);

      setUserLimits(me?.resources || null);
      setCoins(roundCoins(Number(me?.coins || 0)));
      setUsage(usageData || {});
      setServer(serverData);

      setForm({
        name: serverData?.name || '',
        diskMb: Number(serverData?.limits?.diskMb || 0),
        memoryMb: Number(serverData?.limits?.memoryMb || 0),
        cpuPercent: Number(serverData?.limits?.cpuPercent || 0),
        backups: Number(serverData?.limits?.backups || 0),
        databases: Number(serverData?.limits?.databases || 0),
        allocations: Number(serverData?.limits?.allocations || 0),
      });
      loadedServerIdRef.current = resolvedServerId;
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : 'ERR_SERVER_NOT_FOUND';
      setError(translateError(raw));
    } finally {
      setLoading(false);
    }
  }, [resolvedServerId, router, translateError]);

  useEffect(() => {
    if (!enabled) {
      loadedServerIdRef.current = null;
      return;
    }
    if (!resolvedServerId) return;
    if (loadedServerIdRef.current === resolvedServerId) return;
    void loadData();
  }, [enabled, resolvedServerId, loadData]);

  const isServerHourly = server?.billing?.mode === 'hourly';
  const remaining = useMemo(() => {
    if (isServerHourly) {
      return {
        diskMb: billingConfig.limits.maxDiskMb,
        memoryMb: billingConfig.limits.maxMemoryMb,
        cpuPercent: billingConfig.limits.maxCpuPercent,
        backups: billingConfig.limits.maxBackups,
        databases: billingConfig.limits.maxDatabases,
        allocations: billingConfig.limits.maxAllocations,
      };
    }
    return calculateRemainingEditResources(userLimits, usage, server?.limits);
  }, [isServerHourly, billingConfig.limits, userLimits, usage, server]);

  const exceeds = useMemo(() => {
    if (loading || !server || (!isServerHourly && !userLimits)) {
      return { diskMb: false, memoryMb: false, cpuPercent: false, backups: false, databases: false, allocations: false };
    }
    return calculateResourceExceeds(form, remaining);
  }, [loading, server, isServerHourly, userLimits, form, remaining]);

  const oldHourlyRate = roundCoins(server?.billing?.hourlyRate || 0);
  const newHourlyRate = isServerHourly ? calculateRateBreakdown(form, billingConfig.ratesPerHour, {
    locationHourlyRate: server?.billing?.locationHourlyRate || 0,
    eggHourlyRate: server?.billing?.eggHourlyRate || 0,
  }).hourly : 0;
  const canAffordUpgrade = !isServerHourly || newHourlyRate <= oldHourlyRate || coins >= calculateMinimumStartCharge(newHourlyRate);

  const effectiveMinLimits = useMemo<ResourceLimits>(() => (isServerHourly ? {
    diskMb: billingConfig.limits.minDiskMb,
    memoryMb: billingConfig.limits.minMemoryMb,
    cpuPercent: billingConfig.limits.minCpuPercent,
    backups: 0,
    databases: 0,
    allocations: 1,
  } : MIN_SERVER_LIMITS), [isServerHourly, billingConfig.limits]);

  const clientMinViolations: Violations = useMemo(() => {
    return calculateClientMinViolations(form, effectiveMinLimits, (key, val) => tError(key as never, { value: val } as never));
  }, [form, effectiveMinLimits, tError]);

  const mergedViolations: Violations = useMemo(() => ({ ...violations, ...clientMinViolations }), [violations, clientMinViolations]);

  const isFormValid = useMemo(() => {
    if (loading || !server || (!isServerHourly && !userLimits)) return false;
    return Boolean(form.name.trim()) && !Object.values(exceeds).some(Boolean) && Object.keys(mergedViolations).length === 0 && canAffordUpgrade;
  }, [loading, server, isServerHourly, userLimits, form.name, exceeds, mergedViolations, canAffordUpgrade]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return false;

    if (!isFormValid) {
      setError(tError('validationFixRequired'));
      return false;
    }

    setError(null);
    setViolations({});
    setSaving(true);

    try {
      const token = localStorage.getItem('auth_token');
      if (!token) throw new Error(tError('notAuthenticated'));

      const requestBody = {
        name: form.name.trim(),
        limits: {
          diskMb: Number(form.diskMb),
          memoryMb: Number(form.memoryMb),
          cpuPercent: Number(form.cpuPercent),
          backups: Number(form.backups),
          databases: Number(form.databases),
          allocations: Number(form.allocations)
        }
      };

      const safeServerId = encodeURIComponent(resolvedServerId);
      const response = await fetchWithRetry(createApiUrl(`/api/servers/${safeServerId}`).toString(), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(requestBody)
      });

      const data = (await response.json().catch((err) => {
        console.error('Failed to parse server edit response:', err);
        return {};
      })) as { server?: ServerEditData; error?: string | { code?: string; message?: string }; violations?: Record<string, string> };

      if (!response.ok) {
        if (data?.violations) {
          setViolations(data.violations);
          throw new Error(tError('resourceLimitsExceeded'));
        }
        throw new Error(extractApiErrorCode(data, 'ERR_PANEL_UPDATE_FAILED'));
      }

      if (data.server) {
        setServer(data.server);
        setForm({
          name: data.server.name || form.name,
          diskMb: Number(data.server.limits?.diskMb || 0),
          memoryMb: Number(data.server.limits?.memoryMb || 0),
          cpuPercent: Number(data.server.limits?.cpuPercent || 0),
          backups: Number(data.server.limits?.backups || 0),
          databases: Number(data.server.limits?.databases || 0),
          allocations: Number(data.server.limits?.allocations || 0),
        });
      }

      setError(null);
      setViolations({});
      return true;
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : 'ERR_PANEL_UPDATE_FAILED';
      setError(translateError(raw));
      return false;
    } finally {
      setSaving(false);
    }
  };

  return {
    loading,
    server,
    userLimits,
    usage,
    form,
    violations: mergedViolations,
    error,
    saving,
    remaining,
    exceeds,
    isFormValid,
    setForm,
    handleSave,
    loadData,
    isServerHourly,
    billingRates: billingConfig.ratesPerHour,
    coins,
  };
}
