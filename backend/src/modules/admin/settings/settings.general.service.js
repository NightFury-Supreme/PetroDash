const Settings = require('../../../models/Settings');
const DefaultResources = require('../../../models/DefaultResources');
const { clearSettingsCache } = require('../../../lib/settings');
const { getOrSetCache, deleteCache, acquireLock, releaseLock } = require('../../../lib/redis');
const { bumpCacheVersion } = require('../../../utils/cacheVersion');
const { writeAudit } = require('../../../middleware/audit');
const { DEFAULT_REFERRALS } = require('../../../lib/economyDefaults');
const { computeFieldDiffs } = require('../../../utils/safeFields');
const AppError = require('../../../utils/AppError');
const { getAdminCurrencyOverview, refreshExchangeRates } = require('../../currency/currency.service');
const { mergeCurrencyGateways } = require('../../currency/currency.sanitize');
const { isKnownSupportedCurrency, normalizeCurrencyCode } = require('../../../config/currencies');

async function getOrCreateSettings() {
  let doc = await Settings.findOne({});
  if (!doc) {
    doc = await Settings.create({});
  }
  return doc;
}

async function getBrandSettings() {
  return getOrSetCache('admin:settings:brand', async () => {
    const settings = await getOrCreateSettings();
    return {
      siteName: settings.siteName || 'PteroDash',
      siteIcon: settings.siteIcon || '',
    };
  }, 30);
}

async function updateBrandSettings(data, req) {
  const lockKey = 'admin:settings:lock';
  const lockToken = await acquireLock(lockKey, 3000);
  if (!lockToken) throw AppError.conflict('ERR_OPERATION_IN_PROGRESS');

  try {
    const settings = await getOrCreateSettings();
    const changes = {};
    if (data.siteName !== undefined && data.siteName !== settings.siteName) {
      changes.siteName = { old: settings.siteName, new: data.siteName };
      settings.siteName = data.siteName;
    }
    if (data.siteIcon !== undefined && data.siteIcon !== settings.siteIcon) {
      changes.siteIcon = { old: settings.siteIcon, new: data.siteIcon };
      settings.siteIcon = data.siteIcon;
    }

    await settings.save();
    await clearSettingsCache();
    await Promise.allSettled([
      deleteCache('admin:settings:brand'),
      deleteCache('admin:settings'),
      deleteCache('api:config'),
      deleteCache('api:legal:raw'),
      deleteCache('branding:data'),
      deleteCache('site:branding'),
      deleteCache('api:branding'),
    ]);

    await writeAudit(req, 'admin.settings.update.brand', 'settings', 'brand', { changes });
    return {
      siteName: settings.siteName,
      siteIcon: settings.siteIcon,
    };
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

async function getLocalizationSettings() {
  return getOrSetCache('admin:settings:localization', async () => {
    const settings = await getOrCreateSettings();
    const baseCurrency = settings.localization?.currency || 'USD';
    return {
      localization: {
        currency: baseCurrency,
        timezone: settings.localization?.timezone || 'UTC',
        multiCurrency: getAdminCurrencyOverview(settings),
      },
    };
  }, 30);
}

async function updateLocalizationSettings(data, req) {
  const lockKey = 'admin:settings:lock';
  const lockToken = await acquireLock(lockKey, 3000);
  if (!lockToken) throw AppError.conflict('ERR_OPERATION_IN_PROGRESS');

  try {
    const settings = await getOrCreateSettings();
    const loc = data.localization || data;
    settings.localization = settings.localization || {};

    const changes = {};
    let baseCurrencyChanged = false;
    if (loc.currency !== undefined) {
      const nextCurr = normalizeCurrencyCode(loc.currency, '');
      if (!isKnownSupportedCurrency(nextCurr)) throw AppError.badRequest('Invalid currency code', 'ERR_INVALID_CURRENCY');
      if (nextCurr !== settings.localization.currency) {
        changes.currency = { old: settings.localization.currency, new: nextCurr };
        settings.localization.currency = nextCurr;
        baseCurrencyChanged = true;
      }
    }
    if (loc.timezone !== undefined && loc.timezone !== settings.localization.timezone) {
      changes.timezone = { old: settings.localization.timezone, new: loc.timezone };
      settings.localization.timezone = loc.timezone;
    }
    if (baseCurrencyChanged || (loc.multiCurrency && typeof loc.multiCurrency === 'object')) {
      const mc = loc.multiCurrency && typeof loc.multiCurrency === 'object' ? loc.multiCurrency : {};
      const existing = settings.localization.multiCurrency?.toObject
        ? settings.localization.multiCurrency.toObject()
        : (settings.localization.multiCurrency || {});
      const next = { ...existing };
      const activeBase = normalizeCurrencyCode(settings.localization.currency, 'USD');
      if (baseCurrencyChanged) {
        next.manualRates = {};
        const prevEnabled = Array.isArray(existing.enabledCurrencies) ? existing.enabledCurrencies : [];
        next.enabledCurrencies = prevEnabled.includes(activeBase) ? prevEnabled : [activeBase, ...prevEnabled];
        changes.manualRatesClearedOnBaseChange = true;
      }
      if (mc.enabled !== undefined && Boolean(mc.enabled) !== Boolean(existing.enabled)) {
        changes.multiCurrencyEnabled = { old: existing.enabled, new: Boolean(mc.enabled) };
        next.enabled = Boolean(mc.enabled);
      }
      if (mc.autoUpdateRates !== undefined && Boolean(mc.autoUpdateRates) !== Boolean(existing.autoUpdateRates)) {
        changes.autoUpdateRates = { old: existing.autoUpdateRates, new: Boolean(mc.autoUpdateRates) };
        next.autoUpdateRates = Boolean(mc.autoUpdateRates);
      }
      if (mc.fxMarkupPercent !== undefined) {
        const clamped = Math.max(0, Math.min(25, Number(mc.fxMarkupPercent)));
        if (clamped !== existing.fxMarkupPercent) changes.fxMarkupPercent = { old: existing.fxMarkupPercent, new: clamped };
        next.fxMarkupPercent = clamped;
      }
      if (mc.roundingMode !== undefined && mc.roundingMode !== existing.roundingMode) {
        changes.roundingMode = { old: existing.roundingMode, new: mc.roundingMode };
        next.roundingMode = mc.roundingMode;
      }
      if (mc.countryDetection !== undefined && Boolean(mc.countryDetection) !== Boolean(existing.countryDetection)) {
        changes.countryDetection = { old: existing.countryDetection, new: Boolean(mc.countryDetection) };
        next.countryDetection = Boolean(mc.countryDetection);
      }
      if (Array.isArray(mc.enabledCurrencies)) {
        const cleaned = [...new Set(mc.enabledCurrencies.map((c) => normalizeCurrencyCode(c, '')).filter(isKnownSupportedCurrency))];
        if (!cleaned.includes(activeBase)) cleaned.unshift(activeBase);
        changes.enabledCurrencies = cleaned;
        next.enabledCurrencies = cleaned;
      }
      if (mc.currencyGateways && typeof mc.currencyGateways === 'object') {
        const merged = mergeCurrencyGateways(existing.currencyGateways, mc.currencyGateways);
        if (merged.updatedKeys.length) changes.currencyGatewaysUpdated = merged.updatedKeys;
        next.currencyGateways = merged.next;
        settings.markModified('localization.multiCurrency.currencyGateways');
      }
      if (mc.manualRates && typeof mc.manualRates === 'object') {
        const nextManual = baseCurrencyChanged ? {} : { ...(existing.manualRates && typeof existing.manualRates === 'object' ? existing.manualRates : {}) };
        const updatedKeys = [];
        for (const [k, v] of Object.entries(mc.manualRates)) {
          const code = normalizeCurrencyCode(k, '');
          if (!isKnownSupportedCurrency(code) || code === activeBase) continue;
          if (v === null || v === '' || v === undefined) delete nextManual[code];
          else if (Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) < 10000000) nextManual[code] = Number(v);
          updatedKeys.push(code);
        }
        if (updatedKeys.length) changes.manualRatesUpdated = updatedKeys;
        next.manualRates = nextManual;
      }
      settings.localization.multiCurrency = next;
      settings.markModified('localization.multiCurrency');
      settings.markModified('localization.multiCurrency.manualRates');
    }

    await settings.save();
    await clearSettingsCache();
    await Promise.allSettled(['admin:settings:localization', 'admin:settings', 'api:config', 'branding:data', 'api:branding'].map((k) => deleteCache(k)));

    await writeAudit(req, 'admin.settings.update.localization', 'settings', 'localization', { changes });
    return { localization: { currency: settings.localization.currency, timezone: settings.localization.timezone, multiCurrency: getAdminCurrencyOverview(settings) } };
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

async function triggerExchangeRatesRefresh(data, req) {
  const result = await refreshExchangeRates({ force: data?.force !== false, baseCurrency: data?.baseCurrency || null });
  await writeAudit(req, 'admin.settings.refresh_exchange_rates', 'settings', 'localization', {
    baseCurrency: result.baseCurrency || null,
    count: result.count || 0,
    updated: Boolean(result.updated),
  });
  const settings = await getOrCreateSettings();
  return { result, multiCurrency: getAdminCurrencyOverview(settings) };
}

async function getResourcesSettings() {
  return getOrSetCache('admin:settings:resources', async () => {
    let defaults = await DefaultResources.findOne({}).lean();
    if (!defaults) {
      const created = await DefaultResources.create({});
      defaults = created.toObject();
    }
    const { _id: _dbId, __v: _v, createdAt: _c, updatedAt: _u, ...cleanDefaults } = defaults;
    return {
      defaults: cleanDefaults,
    };
  }, 30);
}

async function updateResourcesSettings(data, req) {
  const lockKey = 'admin:settings:lock';
  const lockToken = await acquireLock(lockKey, 3000);
  if (!lockToken) throw AppError.conflict('ERR_OPERATION_IN_PROGRESS');

  try {
    const defaultsData = data.defaults || data;
    let defaultResources = await DefaultResources.findOne({});
    if (!defaultResources) {
      defaultResources = await DefaultResources.create({});
    }
    const origDefaults = defaultResources.toObject();
    Object.assign(defaultResources, defaultsData);
    await defaultResources.save();

    const settings = await getOrCreateSettings();
    settings.defaults = { ...(settings.defaults || {}), ...defaultsData };
    await settings.save();

    await clearSettingsCache();
    await Promise.allSettled([
      deleteCache('admin:settings:resources'),
      deleteCache('admin:settings'),
    ]);

    const changes = computeFieldDiffs(defaultsData, origDefaults, defaultResources.toObject());
    await writeAudit(req, 'admin.settings.update.resources', 'settings', 'resources', { changes });
    return getResourcesSettings();
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

async function getReferralsSettings() {
  return getOrSetCache('admin:settings:referrals', async () => {
    const settings = await getOrCreateSettings();
    return {
      referrals: settings.referrals || { ...DEFAULT_REFERRALS },
    };
  }, 30);
}

async function updateReferralsSettings(data, req) {
  const lockKey = 'admin:settings:lock';
  const lockToken = await acquireLock(lockKey, 3000);
  if (!lockToken) throw AppError.conflict('ERR_OPERATION_IN_PROGRESS');

  try {
    const referralsData = data.referrals || data;
    const settings = await getOrCreateSettings();
    const origReferrals = settings.referrals?.toObject ? settings.referrals.toObject() : (settings.referrals || {});
    settings.referrals = { ...origReferrals, ...referralsData };
    await settings.save();

    await clearSettingsCache();
    await Promise.allSettled([
      deleteCache('admin:settings:referrals'),
      deleteCache('admin:settings'),
      bumpCacheVersion('referrals:global'),
    ]);

    const updatedReferrals = settings.referrals?.toObject ? settings.referrals.toObject() : settings.referrals;
    const changes = computeFieldDiffs(referralsData, origReferrals, updatedReferrals);
    await writeAudit(req, 'admin.settings.update.referrals', 'settings', 'referrals', { changes });
    return getReferralsSettings();
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

module.exports = {
  getOrCreateSettings,
  getBrandSettings,
  updateBrandSettings,
  getLocalizationSettings,
  updateLocalizationSettings,
  triggerExchangeRatesRefresh,
  getResourcesSettings,
  updateResourcesSettings,
  getReferralsSettings,
  updateReferralsSettings,
};

