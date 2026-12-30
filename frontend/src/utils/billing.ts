export type BillingMode = 'classic' | 'hourly';

export interface BillingRates {
  memoryPerGb: number;
  cpuPer100Percent: number;
  diskPerGb: number;
  backups: number;
  databases: number;
  allocations: number;
}

export interface BillingLimits {
  minMemoryMb: number;
  maxMemoryMb: number;
  minCpuPercent: number;
  maxCpuPercent: number;
  minDiskMb: number;
  maxDiskMb: number;
  maxBackups: number;
  maxDatabases: number;
  maxAllocations: number;
}

export interface BillingTopUpConfig {
  creditsPerCurrencyUnit: number;
  minAmount: number;
  maxAmount: number;
  presetAmounts: number[];
}

export interface BillingPlansConfig {
  allowPlanStacking: boolean;
  showPlanPricing: boolean;
  autoSuspendOverQuota: boolean;
  gracePeriodHours: number;
  subscriptionsEnabled: boolean;
}

export interface BillingRenewalConfig {
  enabled: boolean;
  intervalHours: number;
  costCoins: number;
  graceHours: number;
  exemptPremiumUsers: boolean;
}

export interface BillingConfig {
  mode: BillingMode;
  currency?: string;
  ratesPerHour: BillingRates;
  limits: BillingLimits;
  topUp: BillingTopUpConfig;
  plans: BillingPlansConfig;
  renewal: BillingRenewalConfig;
}

export interface ServerRenewalInfo {
  enabled: boolean;
  required: boolean;
  exempt: boolean;
  exemptReason: 'premium' | null;
  expiresAt: string | null;
  graceUntil: string | null;
  costCoins: number;
  intervalHours: number;
  isExpired: boolean;
  inGrace: boolean;
  lastRenewedAt?: string | null;
  totalCoinsRenewed?: number;
}

export interface ServerBillingInfo {
  mode: BillingMode;
  hourlyRate: number;
  locationHourlyRate?: number;
  eggHourlyRate?: number;
  prepaidRunningSeconds: number;
  accruedRunningSeconds: number;
  unbilledCoins?: number;
  lastBilledAt: string | null;
  totalCoinsCharged: number;
}

export interface CoinTransactionItem {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number;
  description: string;
  server: { id: string; name: string } | null;
  createdAt: string;
}

export interface BillingSummary {
  mode: BillingMode;
  currency: string;
  coins: number;
  totalHourlyRate: number;
  activeRunningHourlyRate: number;
  estimatedRunwayHours: number | null;
  hourlyServerCount: number;
  runningServerCount: number;
  ratesPerHour: BillingRates;
  limits: BillingLimits;
  topUp: BillingTopUpConfig;
  plans: BillingPlansConfig;
}

export interface AdminBillingOverview {
  mode: BillingMode;
  currency: string;
  hourlyServers: number;
  classicServers: number;
  activeSubscriptions?: number;
  totalCreditsCirculating: number;
  totalCoinsCharged: number;
  billing: BillingConfig;
}

export const DEFAULT_BILLING_CONFIG: BillingConfig = {
  mode: 'classic',
  currency: 'USD',
  ratesPerHour: {
    memoryPerGb: 0.2,
    cpuPer100Percent: 0.2,
    diskPerGb: 0.02,
    backups: 0.05,
    databases: 0.05,
    allocations: 0.05,
  },
  limits: {
    minMemoryMb: 256,
    maxMemoryMb: 32768,
    minCpuPercent: 25,
    maxCpuPercent: 800,
    minDiskMb: 1024,
    maxDiskMb: 204800,
    maxBackups: 20,
    maxDatabases: 20,
    maxAllocations: 10,
  },
  topUp: {
    creditsPerCurrencyUnit: 100,
    minAmount: 1,
    maxAmount: 1000,
    presetAmounts: [5, 10, 25, 50, 100],
  },
  plans: {
    allowPlanStacking: true,
    showPlanPricing: true,
    autoSuspendOverQuota: true,
    gracePeriodHours: 0,
    subscriptionsEnabled: false,
  },
  renewal: {
    enabled: false,
    intervalHours: 168,
    costCoins: 50,
    graceHours: 24,
    exemptPremiumUsers: true,
  },
};

export function normalizeBillingMode(raw?: string | null): BillingMode {
  return raw === 'hourly' ? 'hourly' : 'classic';
}

export function roundCoins(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function formatCoins(value: number, locale?: string): string {
  const num = roundCoins(value);
  const resolvedLocale = locale?.trim() || undefined;
  return new Intl.NumberFormat(
    resolvedLocale,
    Number.isInteger(num) ? undefined : { minimumFractionDigits: 2, maximumFractionDigits: 2 }
  ).format(num);
}

export function computeTopUpCredits(amount: number, topUp: BillingTopUpConfig = DEFAULT_BILLING_CONFIG.topUp): number {
  const safe = Math.max(0, Number(amount || 0));
  const rate = Math.max(0.01, Number(topUp?.creditsPerCurrencyUnit || DEFAULT_BILLING_CONFIG.topUp.creditsPerCurrencyUnit));
  return roundCoins(safe * rate);
}

export function calculateRateBreakdown(
  limits: { memoryMb: number; cpuPercent: number; diskMb: number; backups: number; databases: number; allocations: number },
  rates: BillingRates = DEFAULT_BILLING_CONFIG.ratesPerHour,
  extras?: { locationHourlyRate?: number; eggHourlyRate?: number }
) {
  const memory = roundCoins((Math.max(0, Number(limits.memoryMb || 0)) / 1024) * Number(rates.memoryPerGb || 0));
  const cpu = roundCoins((Math.max(0, Number(limits.cpuPercent || 0)) / 100) * Number(rates.cpuPer100Percent || 0));
  const disk = roundCoins((Math.max(0, Number(limits.diskMb || 0)) / 1024) * Number(rates.diskPerGb || 0));
  const backups = roundCoins(Math.max(0, Number(limits.backups || 0)) * Number(rates.backups || 0));
  const databases = roundCoins(Math.max(0, Number(limits.databases || 0)) * Number(rates.databases || 0));
  const allocations = roundCoins(Math.max(0, Number(limits.allocations || 0)) * Number(rates.allocations || 0));
  const location = roundCoins(Math.max(0, Number(extras?.locationHourlyRate || 0)));
  const software = roundCoins(Math.max(0, Number(extras?.eggHourlyRate || 0)));
  const hourly = roundCoins(memory + cpu + disk + backups + databases + allocations + location + software);
  return {
    memory,
    cpu,
    disk,
    backups,
    databases,
    allocations,
    location,
    software,
    hourly,
    daily: roundCoins(hourly * 24),
    monthly: roundCoins(hourly * 730),
  };
}

export function calculateMinimumStartCharge(hourlyRate: number): number {
  const rate = Math.max(0, Number(hourlyRate || 0));
  if (rate <= 0) return 0;
  const oneMin = rate / 60;
  return Math.max(0.01, Math.ceil(oneMin * 100 - 1e-9) / 100);
}

export function formatRunway(hours: number | null | undefined): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return '∞';
  if (hours < 1) return `${Math.max(0, Math.round(hours * 60))}m`;
  if (hours >= 48) return `${Math.floor(hours / 24)}d ${Math.round(hours % 24)}h`;
  return `${Math.round(hours * 10) / 10}h`;
}

export function formatRenewalRemaining(targetIso?: string | null, nowMs: number = Date.now()): string | null {
  if (!targetIso) return null;
  const target = new Date(targetIso).getTime();
  if (!Number.isFinite(target)) return null;
  const diffMs = target - nowMs;
  if (diffMs <= 0) return null;
  const totalMinutes = Math.floor(diffMs / 60000);
  if (totalMinutes < 1) return '<1m';
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}
