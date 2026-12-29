const Settings = require('../../models/Settings');
const { getSettings, clearSettingsCache } = require('../../lib/settings');
const { acquireLock, releaseLock, deleteCache } = require('../../lib/redis');
const { safeFetchExternal } = require('../../lib/ssrfGuard');
const { resolveRazorpayConfig } = require('../../lib/razorpay');
const AppError = require('../../utils/AppError');
const { suggestCurrencyFromRequest } = require('./currency.geo');
const { sanitizeRatesMap, sanitizeCurrencyGateways } = require('./currency.sanitize');
const {
  CURRENCY_CATALOG,
  DEFAULT_CURRENCY,
  DEFAULT_MULTICURRENCY_SETTINGS,
  normalizeCurrencyCode,
  getCurrencyDecimals,
  getCurrencyMeta,
  isPayPalSupported,
  isRazorpaySupported,
  isKnownSupportedCurrency,
  roundCurrencyAmount,
} = require('../../config/currencies');

const FX_REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000;
const FX_API_BASE = 'https://open.er-api.com/v6/latest';
const FX_LOCK_KEY = 'currency:fx:refresh';

function getMultiCurrencyConfig(settings) {
  const baseCurrency = normalizeCurrencyCode(settings?.localization?.currency, DEFAULT_CURRENCY);
  const raw = settings?.localization?.multiCurrency || {};
  const enabledList = Array.isArray(raw.enabledCurrencies)
    ? [...new Set(raw.enabledCurrencies.map((c) => normalizeCurrencyCode(c, '')).filter(isKnownSupportedCurrency))]
    : [...DEFAULT_MULTICURRENCY_SETTINGS.enabledCurrencies];
  if (!enabledList.includes(baseCurrency)) enabledList.unshift(baseCurrency);
  const roundingMode = ['standard', 'nearest_integer', 'ending_99'].includes(raw.roundingMode)
    ? raw.roundingMode
    : 'standard';
  const fxMarkupPercent = Number.isFinite(Number(raw.fxMarkupPercent))
    ? Math.max(0, Math.min(25, Number(raw.fxMarkupPercent)))
    : 0;
  return {
    baseCurrency,
    enabled: raw.enabled !== false,
    autoUpdateRates: raw.autoUpdateRates !== false,
    fxMarkupPercent,
    roundingMode,
    countryDetection: raw.countryDetection !== false,
    enabledCurrencies: enabledList,
    currencyGateways: sanitizeCurrencyGateways(raw.currencyGateways),
    manualRates: sanitizeRatesMap(raw.manualRates),
    cachedRates: sanitizeRatesMap(raw.cachedRates),
    ratesBaseCurrency: normalizeCurrencyCode(raw.ratesBaseCurrency, DEFAULT_CURRENCY),
    ratesUpdatedAt: raw.ratesUpdatedAt ? new Date(raw.ratesUpdatedAt) : null,
    ratesSource: String(raw.ratesSource || ''),
  };
}

function resolveExchangeRate(code, cfg) {
  if (code === cfg.baseCurrency) return { rate: 1, source: 'base' };
  if (cfg.manualRates[code]) return { rate: cfg.manualRates[code], source: 'manual' };
  const cached = cfg.cachedRates;
  if (cfg.ratesBaseCurrency === cfg.baseCurrency) {
    if (cached[code]) return { rate: cached[code], source: 'live' };
    return null;
  }
  const baseRate = cfg.ratesBaseCurrency === code ? 1 : cached[cfg.baseCurrency];
  const targetRate = code === cfg.ratesBaseCurrency ? 1 : cached[code];
  if (baseRate && targetRate) return { rate: targetRate / baseRate, source: 'live' };
  return null;
}

function getActiveGatewayStates(settings) {
  const paypalEnabled = Boolean(settings?.payments?.paypal?.enabled && settings?.payments?.paypal?.clientId && settings?.payments?.paypal?.clientSecret);
  const rzp = resolveRazorpayConfig(settings);
  const razorpayEnabled = Boolean(rzp.enabled && rzp.configured && rzp.modeMatches);
  return { paypalEnabled, razorpayEnabled };
}

function getCompatibleGatewaysForCurrency(code, gatewayStates, currencyGateways = {}) {
  const override = currencyGateways?.[code] || {};
  const list = [];
  if (gatewayStates.paypalEnabled && isPayPalSupported(code) && override.paypal !== false) list.push('paypal');
  if (gatewayStates.razorpayEnabled && isRazorpaySupported(code) && override.razorpay !== false) list.push('razorpay');
  return list;
}

function convertFromBase(baseAmount, targetCurrency, settings, { applyMarkup = true, applyRounding = true } = {}) {
  const cfg = getMultiCurrencyConfig(settings);
  const baseNum = Number(baseAmount);
  if (!Number.isFinite(baseNum) || baseNum < 0) {
    throw AppError.badRequest('Invalid base amount', 'ERR_INVALID_AMOUNT');
  }
  const target = normalizeCurrencyCode(targetCurrency, cfg.baseCurrency);
  const resolved = resolveExchangeRate(target, cfg);
  if (!resolved) {
    throw AppError.badRequest(`Exchange rate unavailable for ${target}`, 'ERR_CURRENCY_UNAVAILABLE');
  }
  const isBase = target === cfg.baseCurrency;
  const markupPercent = isBase || !applyMarkup ? 0 : cfg.fxMarkupPercent;
  const effectiveRate = isBase ? 1 : Number((resolved.rate * (1 + markupPercent / 100)).toFixed(8));
  const rawCharged = baseNum * effectiveRate;
  const chargedAmount = isBase
    ? roundCurrencyAmount(baseNum, target, 'standard')
    : roundCurrencyAmount(rawCharged, target, applyRounding ? cfg.roundingMode : 'standard');
  return {
    baseAmount: roundCurrencyAmount(baseNum, cfg.baseCurrency, 'standard'),
    baseCurrency: cfg.baseCurrency,
    chargedAmount,
    chargedCurrency: target,
    exchangeRate: resolved.rate,
    effectiveRate,
    markupPercent,
    roundingMode: isBase ? 'standard' : cfg.roundingMode,
    rateSource: resolved.source,
    rateUpdatedAt: isBase ? null : (cfg.ratesUpdatedAt ? cfg.ratesUpdatedAt.toISOString() : null),
    decimals: getCurrencyDecimals(target),
  };
}

function getAvailableCheckoutCurrencies(settings, req = null) {
  const cfg = getMultiCurrencyConfig(settings);
  const gatewayStates = getActiveGatewayStates(settings);
  const candidateCodes = cfg.enabled ? cfg.enabledCurrencies : [cfg.baseCurrency];
  const currencies = [];
  for (const code of candidateCodes) {
    const gateways = getCompatibleGatewaysForCurrency(code, gatewayStates, cfg.currencyGateways);
    const hasAnyGateway = gatewayStates.paypalEnabled || gatewayStates.razorpayEnabled;
    if (hasAnyGateway && gateways.length === 0) continue;
    const resolved = resolveExchangeRate(code, cfg);
    if (!resolved) continue;
    const isBase = code === cfg.baseCurrency;
    const markupPercent = isBase ? 0 : cfg.fxMarkupPercent;
    const effectiveRate = isBase ? 1 : Number((resolved.rate * (1 + markupPercent / 100)).toFixed(8));
    const meta = getCurrencyMeta(code);
    currencies.push({
      ...meta,
      rate: resolved.rate,
      effectiveRate,
      rateSource: resolved.source,
      gateways,
    });
  }
  const availableCodes = currencies.map((c) => c.code);
  const suggestedCurrency = req ? suggestCurrencyFromRequest(req, cfg, availableCodes) : cfg.baseCurrency;
  return {
    enabled: cfg.enabled,
    baseCurrency: cfg.baseCurrency,
    suggestedCurrency,
    countryDetection: cfg.countryDetection,
    markupPercent: cfg.fxMarkupPercent,
    roundingMode: cfg.roundingMode,
    ratesUpdatedAt: cfg.ratesUpdatedAt ? cfg.ratesUpdatedAt.toISOString() : null,
    ratesSource: cfg.ratesSource,
    currencies,
  };
}

function getAdminCurrencyOverview(settings) {
  const cfg = getMultiCurrencyConfig(settings);
  const gatewayStates = getActiveGatewayStates(settings);
  const catalog = CURRENCY_CATALOG.map((meta) => {
    const resolved = resolveExchangeRate(meta.code, cfg);
    const isBase = meta.code === cfg.baseCurrency;
    const liveOnly = cfg.ratesBaseCurrency === cfg.baseCurrency
      ? (cfg.cachedRates[meta.code] || null)
      : (cfg.cachedRates[meta.code] && cfg.cachedRates[cfg.baseCurrency]
        ? cfg.cachedRates[meta.code] / cfg.cachedRates[cfg.baseCurrency]
        : null);
    const effectiveRate = resolved
      ? (isBase ? 1 : Number((resolved.rate * (1 + cfg.fxMarkupPercent / 100)).toFixed(8)))
      : null;
    const override = cfg.currencyGateways[meta.code] || {};
    const ppSup = isPayPalSupported(meta.code);
    const rzSup = isRazorpaySupported(meta.code);
    const ppAllowed = override.paypal !== false;
    const rzAllowed = override.razorpay !== false;
    return {
      ...meta,
      decimals: getCurrencyDecimals(meta.code),
      enabled: cfg.enabledCurrencies.includes(meta.code),
      liveRate: isBase ? 1 : liveOnly,
      manualRate: cfg.manualRates[meta.code] || null,
      effectiveRate,
      rateSource: resolved?.source || null,
      paypalSupported: ppSup,
      razorpaySupported: rzSup,
      paypalEnabledForCurrency: ppSup && ppAllowed,
      razorpayEnabledForCurrency: rzSup && rzAllowed,
      paypalActive: gatewayStates.paypalEnabled && ppSup && ppAllowed,
      razorpayActive: gatewayStates.razorpayEnabled && rzSup && rzAllowed,
    };
  });
  return {
    baseCurrency: cfg.baseCurrency,
    enabled: cfg.enabled,
    autoUpdateRates: cfg.autoUpdateRates,
    fxMarkupPercent: cfg.fxMarkupPercent,
    roundingMode: cfg.roundingMode,
    countryDetection: cfg.countryDetection,
    enabledCurrencies: cfg.enabledCurrencies,
    currencyGateways: cfg.currencyGateways,
    manualRates: cfg.manualRates,
    ratesUpdatedAt: cfg.ratesUpdatedAt ? cfg.ratesUpdatedAt.toISOString() : null,
    ratesSource: cfg.ratesSource,
    catalog,
  };
}

async function fetchLiveRatesFromProvider(baseCurrency) {
  const url = `${FX_API_BASE}/${encodeURIComponent(normalizeCurrencyCode(baseCurrency))}`;
  const res = await safeFetchExternal(
    url,
    { method: 'GET', timeoutMs: 8000, maxBytes: 256 * 1024, maxRedirects: 1 },
    { allowedProtocols: ['https:'] }
  );
  if (!res.ok) throw new Error(`FX API HTTP ${res.status}`);
  const contentType = String(res.headers?.['content-type'] || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    throw new Error('Unexpected FX API content type');
  }
  const data = JSON.parse(res.buffer.toString('utf8'));
  if (!data || data.result !== 'success' || !data.rates || typeof data.rates !== 'object') {
    throw new Error('Unexpected FX API payload');
  }
  return {
    base: normalizeCurrencyCode(data.base_code || baseCurrency),
    rates: sanitizeRatesMap(data.rates, { restrictToCatalog: true }),
  };
}

async function refreshExchangeRates({ force = false, baseCurrency = null } = {}) {
  const token = await acquireLock(FX_LOCK_KEY, 15000);
  if (!token) return { skipped: true, reason: 'locked' };
  try {
    const settings = await getSettings();
    const cfg = getMultiCurrencyConfig(settings);
    if (!force && !cfg.autoUpdateRates) return { skipped: true, reason: 'disabled' };
    const targetBase = normalizeCurrencyCode(baseCurrency || cfg.baseCurrency);
    const staleMs = cfg.ratesUpdatedAt ? Date.now() - cfg.ratesUpdatedAt.getTime() : Infinity;
    if (!force && cfg.ratesBaseCurrency === targetBase && Object.keys(cfg.cachedRates).length > 0 && staleMs < FX_REFRESH_INTERVAL_MS) {
      return { skipped: true, reason: 'fresh', updatedAt: cfg.ratesUpdatedAt.toISOString() };
    }
    const fetched = await fetchLiveRatesFromProvider(targetBase);
    if (Object.keys(fetched.rates).length === 0) {
      throw new Error('FX API returned empty supported rates');
    }
    const now = new Date();
    const existing = await Settings.findOne({}, { _id: 1 }).lean();
    if (!existing) await Settings.create({});
    await Settings.updateOne(
      existing ? { _id: existing._id } : {},
      {
        $set: {
          'localization.multiCurrency.cachedRates': fetched.rates,
          'localization.multiCurrency.ratesBaseCurrency': fetched.base,
          'localization.multiCurrency.ratesUpdatedAt': now,
          'localization.multiCurrency.ratesSource': 'open.er-api.com',
        },
      }
    );
    await clearSettingsCache();
    await Promise.allSettled([
      deleteCache('admin:settings:localization'),
      deleteCache('admin:settings'),
      deleteCache('api:config'),
    ]);
    return { updated: true, baseCurrency: fetched.base, count: Object.keys(fetched.rates).length, updatedAt: now.toISOString(), source: 'open.er-api.com' };
  } catch (err) {
    process.stderr.write(`[Currency] Exchange rate refresh failed: ${err?.message || err}\n`);
    if (force) throw AppError.serviceUnavailable('Failed to refresh exchange rates', 'ERR_FX_REFRESH_FAILED');
    return { updated: false, error: err?.message || 'fx_refresh_failed' };
  } finally {
    await releaseLock(FX_LOCK_KEY, token);
  }
}

module.exports = {
  FX_REFRESH_INTERVAL_MS,
  getMultiCurrencyConfig,
  getActiveGatewayStates,
  getCompatibleGatewaysForCurrency,
  resolveExchangeRate,
  convertFromBase,
  getAvailableCheckoutCurrencies,
  getAdminCurrencyOverview,
  refreshExchangeRates,
};
