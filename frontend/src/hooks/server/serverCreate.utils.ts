import { extractApiErrorCode } from '@/utils/api/parseApiError';
import {
  MIN_SERVER_LIMITS,
  calculateResourceExceeds,
  calculateClientMinViolations,
} from './serverCalc';
import type {
  EggOption,
  LocationOption,
  CreateResourceLimits,
  CreateFormData,
  Violations,
  ResourceLimits,
} from './types';

export interface CreateServerMemoryCache {
  mode: 'classic' | 'hourly';
  eggs: EggOption[];
  locations: LocationOption[];
  resources: CreateResourceLimits | null;
  usage: Partial<CreateResourceLimits & { servers: number }>;
  coins: number;
  lastFetched: number;
}

export const MIN_CREATE_LIMITS: ResourceLimits = MIN_SERVER_LIMITS;

export function extractPlanTokens(plansData: unknown): Set<string> {
  if (!Array.isArray(plansData)) return new Set();
  const tokens = plansData
    .filter((p: { status?: string }) => !p.status || p.status === 'active')
    .flatMap((p: { planId?: { name?: string; id?: string } }) => {
      if (typeof p?.planId === 'object' && p?.planId !== null) {
        return [p.planId.name, p.planId.id];
      }
      return [];
    })
    .filter(Boolean) as string[];
  return new Set(tokens);
}

function filterByAllowedPlans<T extends { allowedPlans?: string[] }>(
  items: T[],
  planTokens: Set<string>
): Array<T & { isPlanAllowed: boolean }> {
  return (items || []).map((item) => {
    const allowedPlans = Array.isArray(item.allowedPlans) ? item.allowedPlans : [];
    const isAllowed = allowedPlans.length === 0 || allowedPlans.some((ap) => planTokens.has(String(ap)));
    return {
      ...item,
      isPlanAllowed: isAllowed,
    };
  });
}

export function filterAllowedEggs(eggsData: EggOption[], planTokens: Set<string>): EggOption[] {
  return filterByAllowedPlans(eggsData as Array<EggOption & { allowedPlans?: string[] }>, planTokens);
}

export function filterAllowedLocations(locsData: LocationOption[], planTokens: Set<string>): LocationOption[] {
  return filterByAllowedPlans(locsData as Array<LocationOption & { allowedPlans?: string[] }>, planTokens);
}

export function computeRemainingResources(
  resources: CreateResourceLimits | null,
  usage: Partial<ResourceLimits & { servers: number }>
) {
  if (!resources) {
    return { diskMb: 0, memoryMb: 0, cpuPercent: 0, backups: 0, databases: 0, allocations: 0, serverSlots: 0 };
  }
  return {
    diskMb: Math.max(0, resources.diskMb - (usage.diskMb || 0)),
    memoryMb: Math.max(0, resources.memoryMb - (usage.memoryMb || 0)),
    cpuPercent: Math.max(0, resources.cpuPercent - (usage.cpuPercent || 0)),
    backups: Math.max(0, resources.backups - (usage.backups || 0)),
    databases: Math.max(0, resources.databases - (usage.databases || 0)),
    allocations: Math.max(0, resources.allocations - (usage.allocations || 0)),
    serverSlots: Math.max(0, resources.serverSlots - (usage.servers || 0))
  };
}

export function computeExceeds(
  form: CreateFormData,
  remaining: ReturnType<typeof computeRemainingResources>
) {
  return calculateResourceExceeds(form, remaining);
}

export function computeMinViolations(
  form: CreateFormData,
  tError: (key: string, values?: Record<string, string | number | Date>) => string,
  minLimits: ResourceLimits = MIN_CREATE_LIMITS
): Violations {
  return calculateClientMinViolations(form, minLimits, (key, value) => tError(key, { value }));
}

export interface CreationErrorResponse {
  error?: string | { code?: string; message?: string };
  violations?: Record<string, string>;
  details?: { fieldErrors?: Record<string, string[]>; errors?: Array<{ detail?: string; message?: string }> };
}

export function parseCreationErrorResponse(data: CreationErrorResponse): { errorCode: string; violations?: Record<string, string> } {
  const errorCode = extractApiErrorCode(data, 'ERR_PANEL_SERVER_CREATION_FAILED');
  let violations: Record<string, string> | undefined;

  if (data?.violations) {
    violations = data.violations;
  } else if (data?.details?.fieldErrors) {
    const v: Record<string, string> = {};
    for (const [k, errs] of Object.entries(data.details.fieldErrors)) {
      if (Array.isArray(errs) && errs.length > 0) v[k] = String(errs[0]);
    }
    violations = v;
  }

  return { errorCode, violations };
}
