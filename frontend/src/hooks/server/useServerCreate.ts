import { useTranslations } from 'next-intl';
import { fetchWithRetry } from "@/utils/fetchWithRetry";
import { fetchCurrentUser } from "@/utils/userCache";
import { useBillingConfig } from "@/hooks/billing";
import { calculateRateBreakdown, calculateMinimumStartCharge, roundCoins } from "@/utils/billing";
import { createApiUrl } from "@/utils/api/createApiUrl";
import { registerClientCache } from "@/utils/clientCaches";
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useRouter } from '@/i18n/routing';
import type { EggOption, LocationOption, CreateResourceLimits, CreateFormData, Violations } from './types';
import { MIN_SERVER_LIMITS } from './serverCalc';
import {
  CreateServerMemoryCache,
  CreationErrorResponse,
  extractPlanTokens,
  filterAllowedEggs,
  filterAllowedLocations,
  computeRemainingResources,
  computeExceeds,
  computeMinViolations,
  parseCreationErrorResponse,
} from './serverCreate.utils';

export type ResourceLimits = CreateResourceLimits;
export type { EggOption, LocationOption, CreateResourceLimits, CreateFormData, Violations };

let createServerMemoryCache: CreateServerMemoryCache | null = null;
let inFlightCreatePromise: Promise<void> | null = null;
const CACHE_TTL_MS = 30000;

export function clearServerCreateCache() {
  createServerMemoryCache = null;
  inFlightCreatePromise = null;
}

registerClientCache(clearServerCreateCache);

export function useServerCreate(options: { enabled?: boolean } = {}) {
  const enabled = options.enabled ?? true;
  const tError = useTranslations('GlobalErrors');
  const tErrorBackend = useTranslations('BackendErrors');
  const router = useRouter();
  const { config: billingConfig, isHourly, loaded: billingLoaded, error: billingError } = useBillingConfig();

  const [loading, setLoading] = useState<boolean>(!createServerMemoryCache || createServerMemoryCache.mode !== billingConfig.mode);
  const [error, setError] = useState<string | null>(null);
  const [eggs, setEggs] = useState<EggOption[]>(() => createServerMemoryCache?.eggs || []);
  const [locations, setLocations] = useState<LocationOption[]>(() => createServerMemoryCache?.locations || []);
  const [resources, setResources] = useState<CreateResourceLimits | null>(() => createServerMemoryCache?.resources || null);
  const [usage, setUsage] = useState<Partial<CreateResourceLimits & { servers: number }>>(() => createServerMemoryCache?.usage || {});
  const [coins, setCoins] = useState<number>(() => createServerMemoryCache?.coins ?? 0);

  const [form, setForm] = useState<CreateFormData>(() => ({
    name: '',
    eggId: '',
    locationId: '',
    diskMb: 1024,
    memoryMb: 512,
    cpuPercent: 50,
    backups: 0,
    databases: 0,
    allocations: 1,
  }));

  const [violations, setViolations] = useState<Violations>({});
  const [saving, setSaving] = useState(false);
  const submitInFlightRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const applyCache = useCallback((cache: CreateServerMemoryCache) => {
    if (!isMountedRef.current) return;
    setEggs(cache.eggs);
    setLocations(cache.locations);
    setResources(cache.resources);
    setUsage(cache.usage);
    setCoins(cache.coins);
    setError(null);
    setLoading(false);
  }, []);

  const loadData = useCallback(async (force = false) => {
    if (!billingLoaded) {
      if (billingError && isMountedRef.current) {
        setError(tErrorBackend.has(billingError) ? tErrorBackend(billingError) : tError('failedToLoadCreationData'));
        setLoading(false);
      }
      return;
    }

    const modeMatches = createServerMemoryCache?.mode === billingConfig.mode;
    const isFresh = modeMatches && createServerMemoryCache && (Date.now() - createServerMemoryCache.lastFetched < CACHE_TTL_MS);
    if (!force && isFresh && createServerMemoryCache) {
      applyCache(createServerMemoryCache);
      return;
    }

    if (inFlightCreatePromise && modeMatches && !force) {
      await inFlightCreatePromise;
      if (createServerMemoryCache && createServerMemoryCache.mode === billingConfig.mode) {
        applyCache(createServerMemoryCache);
      }
      return;
    }

    const doFetch = async () => {
      try {
        if ((!createServerMemoryCache || !modeMatches) && isMountedRef.current) setLoading(true);
        if (isMountedRef.current) setError(null);

        const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
        if (!token) {
          const redirect = typeof window !== 'undefined' ? (window.location.pathname + window.location.search) : '/dashboard';
          router.replace(`/login?redirect=${encodeURIComponent(redirect)}`);
          return;
        }

        const headers = { Authorization: `Bearer ${token}` };
        const [eggsRes, locsRes, userData, usageRes, plansRes] = await Promise.all([
          fetchWithRetry(createApiUrl('/api/eggs').toString(), { headers }),
          fetchWithRetry(createApiUrl('/api/locations').toString(), { headers }),
          fetchCurrentUser({ force }),
          fetchWithRetry(createApiUrl('/api/servers/usage').toString(), { headers }),
          isHourly
            ? Promise.resolve(null)
            : fetchWithRetry(createApiUrl('/api/user/plans').toString(), {
                headers: { ...headers, 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
              }),
        ]);

        if (!eggsRes.ok || !locsRes.ok || !userData || !usageRes.ok || (plansRes && !plansRes.ok)) {
          throw new Error(tError('failedToLoadCreationData'));
        }

        const [eggsData, locsData, usageData, plansData] = await Promise.all([
          eggsRes.json(),
          locsRes.json(),
          usageRes.json(),
          plansRes ? plansRes.json() : Promise.resolve([]),
        ]);

        const planTokens = extractPlanTokens(plansData);
        const eggsFiltered: EggOption[] = isHourly
          ? (eggsData || []).map((e: EggOption) => ({ ...e, isPlanAllowed: true }))
          : filterAllowedEggs(eggsData, planTokens);
        const locsFiltered: LocationOption[] = isHourly
          ? (locsData || []).map((l: LocationOption) => ({ ...l, isPlanAllowed: true }))
          : filterAllowedLocations(locsData, planTokens);
        const nextCoins = roundCoins(Number(userData.coins || 0));

        createServerMemoryCache = {
          mode: billingConfig.mode,
          eggs: eggsFiltered,
          locations: locsFiltered,
          resources: userData.resources,
          usage: usageData,
          coins: nextCoins,
          lastFetched: Date.now(),
        };

        if (isMountedRef.current) {
          setEggs(eggsFiltered);
          setLocations(locsFiltered);
          setResources(userData.resources);
          setUsage(usageData);
          setCoins(nextCoins);
          setForm(prev => {
            const currentEggAllowed = eggsFiltered.some(e => e.id === prev.eggId && e.isPlanAllowed);
            const currentLocAllowed = locsFiltered.some(l => l.id === prev.locationId && l.isPlanAllowed);
            return {
              ...prev,
              eggId: currentEggAllowed ? prev.eggId : '',
              locationId: currentLocAllowed ? prev.locationId : '',
            };
          });
        }
      } catch (err: unknown) {
        if (isMountedRef.current) setError(err instanceof Error ? err.message : tError('failedToLoadData'));
      } finally {
        if (isMountedRef.current) setLoading(false);
      }
    };

    const currentPromise = doFetch().finally(() => {
      if (inFlightCreatePromise === currentPromise) inFlightCreatePromise = null;
    });
    inFlightCreatePromise = currentPromise;
    await currentPromise;
  }, [router, tError, tErrorBackend, isHourly, billingConfig.mode, billingLoaded, billingError, applyCache]);

  useEffect(() => {
    if (!enabled) return;
    void loadData();
    const handleReset = () => { clearServerCreateCache(); if (isMountedRef.current) void loadData(true); };
    const events = ['servers:update', 'resources:update', 'user:refresh', 'billing:update'];
    events.forEach((ev) => window.addEventListener(ev, handleReset));
    return () => events.forEach((ev) => window.removeEventListener(ev, handleReset));
  }, [enabled, loadData]);

  const vpsRemaining = useMemo<CreateResourceLimits>(() => ({
    diskMb: billingConfig.limits.maxDiskMb, memoryMb: billingConfig.limits.maxMemoryMb, cpuPercent: billingConfig.limits.maxCpuPercent,
    backups: billingConfig.limits.maxBackups, databases: billingConfig.limits.maxDatabases, allocations: billingConfig.limits.maxAllocations, serverSlots: 999999,
  }), [billingConfig.limits]);
  const remaining = useMemo(() => (isHourly ? vpsRemaining : computeRemainingResources(resources, usage)), [isHourly, vpsRemaining, resources, usage]);
  const exceeds = useMemo(() => computeExceeds(form, remaining), [form, remaining]);
  const selectedEgg = eggs.find((e) => e.id === form.eggId);
  const selectedLoc = locations.find((l) => l.id === form.locationId);
  const hourlyCost = useMemo(
    () => (isHourly ? calculateRateBreakdown(form, billingConfig.ratesPerHour, { locationHourlyRate: Number(selectedLoc?.hourlyRate || 0), eggHourlyRate: Number(selectedEgg?.hourlyRate || 0) }).hourly : 0),
    [isHourly, form, billingConfig.ratesPerHour, selectedLoc?.hourlyRate, selectedEgg?.hourlyRate]
  );
  const canAfford = !isHourly || coins >= calculateMinimumStartCharge(hourlyCost);
  const effectiveMinLimits = useMemo(() => (isHourly ? { diskMb: billingConfig.limits.minDiskMb, memoryMb: billingConfig.limits.minMemoryMb, cpuPercent: billingConfig.limits.minCpuPercent, backups: 0, databases: 0, allocations: 1 } : MIN_SERVER_LIMITS), [isHourly, billingConfig.limits]);
  const clientMinViolations = useMemo(() => computeMinViolations(form, tError, effectiveMinLimits), [form, tError, effectiveMinLimits]);
  const mergedViolations = useMemo(() => ({ ...violations, ...clientMinViolations }), [violations, clientMinViolations]);

  const isValidName = /^[a-zA-Z0-9\s\-_]+$/.test(form.name);
  const isFormValid = Boolean(
    form.name.trim() && isValidName && form.eggId && (isHourly || selectedEgg?.isPlanAllowed) &&
    form.locationId && (isHourly || selectedLoc?.isPlanAllowed) &&
    Object.keys(clientMinViolations).length === 0 && !Object.values(exceeds).some(Boolean) && remaining.serverSlots > 0 && canAfford
  );

  const handleSave = async (e?: React.FormEvent): Promise<{ id: string; status: string; queued: boolean } | null> => {
    if (e) e.preventDefault();
    if (!isFormValid || saving || submitInFlightRef.current) return null;

    submitInFlightRef.current = true;
    setSaving(true);
    setError(null);
    setViolations({});

    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      if (!token) throw new Error(tError('notAuthenticated'));

      const response = await fetchWithRetry(createApiUrl('/api/servers').toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: form.name.trim(),
          eggId: form.eggId,
          locationId: form.locationId,
          limits: { diskMb: form.diskMb, memoryMb: form.memoryMb, cpuPercent: form.cpuPercent, backups: form.backups, databases: form.databases, allocations: form.allocations },
        }),
      });

      const data = (await response.json().catch((err) => {
        console.error('Failed to parse server creation response:', err);
        return {};
      })) as CreationErrorResponse;

      if (!response.ok) {
        const parsed = parseCreationErrorResponse(data);
        if (parsed.violations) setViolations(parsed.violations);
        throw new Error(parsed.errorCode);
      }

      clearServerCreateCache();
      void fetchCurrentUser({ force: true }).catch((err) => {
        console.error('Failed to refresh user after server creation:', err);
      });
      window.dispatchEvent(new CustomEvent('servers:update'));
      window.dispatchEvent(new CustomEvent('resources:update'));
      const srv = (data as { server?: { id?: string; status?: string }; queued?: boolean })?.server;
      const queued = Boolean((data as { queued?: boolean })?.queued || srv?.status === 'queued');
      if (srv?.id) {
        return { id: String(srv.id), status: String(srv.status || (queued ? 'queued' : 'creating')), queued };
      }
      return { id: '', status: queued ? 'queued' : 'creating', queued };
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : 'failedToCreateServer';
      const translated = tErrorBackend.has(raw) ? tErrorBackend(raw) : (tError.has(raw) ? tError(raw) : raw);
      setError(translated);
      return null;
    } finally {
      submitInFlightRef.current = false;
      setSaving(false);
    }
  };

  return { loading, error, eggs, locations, form, setForm, violations: mergedViolations, saving, remaining, exceeds, isFormValid, handleSave, isHourly, billingConfig, coins, canAfford };
}

export type Egg = EggOption;
export type Location = LocationOption;
