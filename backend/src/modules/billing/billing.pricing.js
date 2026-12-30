const { DEFAULT_RATES_PER_HOUR } = require('../../lib/economyDefaults');

const BILLABLE_POWER_STATES = new Set(['running', 'starting', 'restarting']);
const SECONDS_PER_HOUR = 3600;
const MAX_METER_DELTA_SECONDS = 3600;
const MIN_START_SECONDS = 60;

const DEFAULT_BILLING_CONFIG = {
  mode: 'classic',
  ratesPerHour: { ...DEFAULT_RATES_PER_HOUR },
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

function roundCoins(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function roundMicroCoins(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 1e6) / 1e6;
}

function calculateMinimumStartCharge(hourlyRate) {
  const rate = Math.max(0, Number(hourlyRate || 0));
  if (rate <= 0) return 0;
  const oneMin = (rate * MIN_START_SECONDS) / SECONDS_PER_HOUR;
  return Math.max(0.01, Math.ceil(oneMin * 100 - 1e-9) / 100);
}

function calculateUsageCoins(elapsedSeconds, hourlyRate) {
  const secs = Math.max(0, Number(elapsedSeconds || 0));
  const rate = Math.max(0, Number(hourlyRate || 0));
  if (secs <= 0 || rate <= 0) return 0;
  return roundMicroCoins((secs / SECONDS_PER_HOUR) * rate);
}

function normalizeBillingMode(raw) {
  return raw === 'hourly' ? 'hourly' : 'classic';
}

function getBillingConfig(settings) {
  const raw = settings?.billing || {};
  const rates = raw.ratesPerHour || {};
  const limits = raw.limits || {};
  const topUp = raw.topUp || {};
  const plans = raw.plans || {};
  const renewal = raw.renewal || {};
  const presets = Array.isArray(topUp.presetAmounts) && topUp.presetAmounts.length > 0
    ? topUp.presetAmounts.map((n) => roundCoins(Number(n))).filter((n) => n > 0).slice(0, 8)
    : DEFAULT_BILLING_CONFIG.topUp.presetAmounts;

  return {
    mode: normalizeBillingMode(raw.mode),
    ratesPerHour: {
      memoryPerGb: Math.max(0, Number(rates.memoryPerGb ?? DEFAULT_BILLING_CONFIG.ratesPerHour.memoryPerGb)),
      cpuPer100Percent: Math.max(0, Number(rates.cpuPer100Percent ?? DEFAULT_BILLING_CONFIG.ratesPerHour.cpuPer100Percent)),
      diskPerGb: Math.max(0, Number(rates.diskPerGb ?? DEFAULT_BILLING_CONFIG.ratesPerHour.diskPerGb)),
      backups: Math.max(0, Number(rates.backups ?? DEFAULT_BILLING_CONFIG.ratesPerHour.backups)),
      databases: Math.max(0, Number(rates.databases ?? DEFAULT_BILLING_CONFIG.ratesPerHour.databases)),
      allocations: Math.max(0, Number(rates.allocations ?? DEFAULT_BILLING_CONFIG.ratesPerHour.allocations)),
    },
    limits: {
      minMemoryMb: Math.max(128, Math.floor(Number(limits.minMemoryMb ?? DEFAULT_BILLING_CONFIG.limits.minMemoryMb))),
      maxMemoryMb: Math.max(128, Math.floor(Number(limits.maxMemoryMb ?? DEFAULT_BILLING_CONFIG.limits.maxMemoryMb))),
      minCpuPercent: Math.max(10, Math.floor(Number(limits.minCpuPercent ?? DEFAULT_BILLING_CONFIG.limits.minCpuPercent))),
      maxCpuPercent: Math.max(10, Math.floor(Number(limits.maxCpuPercent ?? DEFAULT_BILLING_CONFIG.limits.maxCpuPercent))),
      minDiskMb: Math.max(100, Math.floor(Number(limits.minDiskMb ?? DEFAULT_BILLING_CONFIG.limits.minDiskMb))),
      maxDiskMb: Math.max(100, Math.floor(Number(limits.maxDiskMb ?? DEFAULT_BILLING_CONFIG.limits.maxDiskMb))),
      maxBackups: Math.max(0, Math.floor(Number(limits.maxBackups ?? DEFAULT_BILLING_CONFIG.limits.maxBackups))),
      maxDatabases: Math.max(0, Math.floor(Number(limits.maxDatabases ?? DEFAULT_BILLING_CONFIG.limits.maxDatabases))),
      maxAllocations: Math.max(1, Math.floor(Number(limits.maxAllocations ?? DEFAULT_BILLING_CONFIG.limits.maxAllocations))),
    },
    topUp: {
      creditsPerCurrencyUnit: Math.max(0.01, Number(topUp.creditsPerCurrencyUnit ?? DEFAULT_BILLING_CONFIG.topUp.creditsPerCurrencyUnit)),
      minAmount: Math.max(0.01, Number(topUp.minAmount ?? DEFAULT_BILLING_CONFIG.topUp.minAmount)),
      maxAmount: Math.max(1, Number(topUp.maxAmount ?? DEFAULT_BILLING_CONFIG.topUp.maxAmount)),
      presetAmounts: presets.length > 0 ? presets : DEFAULT_BILLING_CONFIG.topUp.presetAmounts,
    },
    plans: {
      allowPlanStacking: plans.allowPlanStacking ?? DEFAULT_BILLING_CONFIG.plans.allowPlanStacking,
      showPlanPricing: plans.showPlanPricing ?? DEFAULT_BILLING_CONFIG.plans.showPlanPricing,
      autoSuspendOverQuota: plans.autoSuspendOverQuota ?? DEFAULT_BILLING_CONFIG.plans.autoSuspendOverQuota,
      gracePeriodHours: Math.max(0, Math.floor(Number(plans.gracePeriodHours ?? DEFAULT_BILLING_CONFIG.plans.gracePeriodHours))),
      subscriptionsEnabled: plans.subscriptionsEnabled ?? DEFAULT_BILLING_CONFIG.plans.subscriptionsEnabled,
    },
    renewal: {
      enabled: renewal.enabled ?? DEFAULT_BILLING_CONFIG.renewal.enabled,
      intervalHours: Math.max(1, Math.floor(Number(renewal.intervalHours ?? DEFAULT_BILLING_CONFIG.renewal.intervalHours))),
      costCoins: roundCoins(Math.max(0, Number(renewal.costCoins ?? DEFAULT_BILLING_CONFIG.renewal.costCoins))),
      graceHours: Math.max(0, Math.floor(Number(renewal.graceHours ?? DEFAULT_BILLING_CONFIG.renewal.graceHours))),
      exemptPremiumUsers: renewal.exemptPremiumUsers ?? DEFAULT_BILLING_CONFIG.renewal.exemptPremiumUsers,
    },
  };
}

function isHourlyMode(settings) {
  return normalizeBillingMode(settings?.billing?.mode) === 'hourly';
}

function isServerHourlyMode(server) {
  return normalizeBillingMode(server?.billing?.mode) === 'hourly';
}

function isBillablePowerState(powerState) {
  return BILLABLE_POWER_STATES.has(String(powerState || '').trim().toLowerCase());
}

function calculateRateBreakdown(limits = {}, rates = DEFAULT_BILLING_CONFIG.ratesPerHour, extras = {}) {
  const memoryGb = Math.max(0, Number(limits.memoryMb || 0)) / 1024;
  const cpuUnits = Math.max(0, Number(limits.cpuPercent || 0)) / 100;
  const diskGb = Math.max(0, Number(limits.diskMb || 0)) / 1024;
  const backups = Math.max(0, Number(limits.backups || 0));
  const databases = Math.max(0, Number(limits.databases || 0));
  const allocations = Math.max(0, Number(limits.allocations || 0));

  const memory = roundCoins(memoryGb * Number(rates.memoryPerGb || 0));
  const cpu = roundCoins(cpuUnits * Number(rates.cpuPer100Percent || 0));
  const disk = roundCoins(diskGb * Number(rates.diskPerGb || 0));
  const backupCost = roundCoins(backups * Number(rates.backups || 0));
  const databaseCost = roundCoins(databases * Number(rates.databases || 0));
  const allocationCost = roundCoins(allocations * Number(rates.allocations || 0));
  const locationCost = roundCoins(Math.max(0, Number(extras?.locationHourlyRate || 0)));
  const softwareCost = roundCoins(Math.max(0, Number(extras?.eggHourlyRate || 0)));
  const total = roundCoins(memory + cpu + disk + backupCost + databaseCost + allocationCost + locationCost + softwareCost);

  return {
    memory,
    cpu,
    disk,
    backups: backupCost,
    databases: databaseCost,
    allocations: allocationCost,
    location: locationCost,
    software: softwareCost,
    hourly: total,
    daily: roundCoins(total * 24),
    monthly: roundCoins(total * 730),
  };
}

function calculateHourlyRate(limits, rates, extras = {}) {
  return calculateRateBreakdown(limits, rates, extras).hourly;
}

function computeTopUpCredits(amount, topUpConfig = DEFAULT_BILLING_CONFIG.topUp) {
  const safeAmount = Math.max(0, Number(amount || 0));
  const rate = Math.max(0.01, Number(topUpConfig?.creditsPerCurrencyUnit || DEFAULT_BILLING_CONFIG.topUp.creditsPerCurrencyUnit));
  return roundCoins(safeAmount * rate);
}

function validateServerBounds(limits = {}, billingConfig = DEFAULT_BILLING_CONFIG) {
  const b = billingConfig.limits || DEFAULT_BILLING_CONFIG.limits;
  const violations = {};
  const parseLimit = (raw, fallback) => (raw === undefined || raw === null || raw === '' ? fallback : Number(raw));
  const mem = parseLimit(limits.memoryMb, 0);
  const cpu = parseLimit(limits.cpuPercent, 0);
  const disk = parseLimit(limits.diskMb, 0);
  const backups = parseLimit(limits.backups, 0);
  const databases = parseLimit(limits.databases, 0);
  const allocations = parseLimit(limits.allocations, 0);

  if (!Number.isFinite(mem) || mem < b.minMemoryMb || mem > b.maxMemoryMb) violations.memoryMb = `Memory must be between ${b.minMemoryMb} MB and ${b.maxMemoryMb} MB`;
  if (!Number.isFinite(cpu) || cpu < b.minCpuPercent || cpu > b.maxCpuPercent) violations.cpuPercent = `CPU must be between ${b.minCpuPercent}% and ${b.maxCpuPercent}%`;
  if (!Number.isFinite(disk) || disk < b.minDiskMb || disk > b.maxDiskMb) violations.diskMb = `Disk must be between ${b.minDiskMb} MB and ${b.maxDiskMb} MB`;
  if (!Number.isFinite(backups) || backups < 0 || backups > b.maxBackups) violations.backups = `Backups must be between 0 and ${b.maxBackups}`;
  if (!Number.isFinite(databases) || databases < 0 || databases > b.maxDatabases) violations.databases = `Databases must be between 0 and ${b.maxDatabases}`;
  if (!Number.isFinite(allocations) || allocations < 1 || allocations > b.maxAllocations) violations.allocations = `Ports must be between 1 and ${b.maxAllocations}`;
  return violations;
}

function recomputePrepaidAfterResize(oldPrepaidSeconds, oldRate, newRate) {
  const prepaid = Math.max(0, Math.floor(Number(oldPrepaidSeconds || 0)));
  const prevRate = Math.max(0, Number(oldRate || 0));
  const nextRate = Math.max(0, Number(newRate || 0));
  if (nextRate === 0) return 0;
  if (prepaid <= 0 || prevRate <= 0) return 0;
  const remainingValue = (prepaid / SECONDS_PER_HOUR) * prevRate;
  return Math.max(0, Math.floor((remainingValue / nextRate) * SECONDS_PER_HOUR));
}

function estimateRunwayHours(coins, totalHourlyRate) {
  const rate = Math.max(0, Number(totalHourlyRate || 0));
  if (rate <= 0) return null;
  const bal = Math.max(0, Number(coins || 0));
  return Math.floor((bal / rate) * 10) / 10;
}

module.exports = {
  SECONDS_PER_HOUR,
  MIN_START_SECONDS,
  MAX_METER_DELTA_SECONDS,
  DEFAULT_BILLING_CONFIG,
  roundCoins,
  roundMicroCoins,
  calculateMinimumStartCharge,
  calculateUsageCoins,
  normalizeBillingMode,
  getBillingConfig,
  isHourlyMode,
  isServerHourlyMode,
  isBillablePowerState,
  calculateRateBreakdown,
  calculateHourlyRate,
  computeTopUpCredits,
  validateServerBounds,
  recomputePrepaidAfterResize,
  estimateRunwayHours,
};
