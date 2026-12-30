const { getOrCreateSettings } = require('./settings.general.service');
const { clearSettingsCache } = require('../../../lib/settings');
const { getOrSetCache, deleteCache, acquireLock, releaseLock } = require('../../../lib/redis');
const { writeAudit } = require('../../../middleware/audit');
const {
  LEGAL_LOCALES,
  isValidLegalLocale,
  toTranslationsObject,
  getAllDefaultLegalDocs,
} = require('../../../config/legalDefaults');
const AppError = require('../../../utils/AppError');

function applyTranslationsPatch(currentMap, patch, docChanges, prefix) {
  const next = { ...currentMap };
  let mutated = false;
  for (const [rawKey, rawVal] of Object.entries(patch)) {
    const code = String(rawKey || '').trim().toLowerCase();
    if (!isValidLegalLocale(code)) continue;
    const cleaned = String(rawVal || '').replace(/\r\n/g, '\n');
    const prev = next[code] || '';
    if (!cleaned.trim()) {
      if (code in next) {
        docChanges[`${prefix}.${code}`] = { oldLength: prev.length, newLength: 0, reset: true };
        delete next[code];
        mutated = true;
      }
    } else if (cleaned !== prev) {
      docChanges[`${prefix}.${code}`] = { oldLength: prev.length, newLength: cleaned.length };
      next[code] = cleaned;
      mutated = true;
    }
  }
  return { next, mutated };
}

async function getLegalSettings() {
  return getOrSetCache('admin:settings:legal', async () => {
    const settings = await getOrCreateSettings();
    const legal = settings.legal || {};
    const siteName = settings.siteName || 'PteroDash';
    const termsTranslations = toTranslationsObject(legal.termsTranslations, legal.termsContent);
    const privacyTranslations = toTranslationsObject(legal.privacyTranslations, legal.privacyContent);
    return {
      legal: {
        siteName,
        locales: LEGAL_LOCALES,
        termsContent: termsTranslations.en || '',
        termsTranslations,
        termsUpdatedAt: legal.termsUpdatedAt ? new Date(legal.termsUpdatedAt).toISOString() : null,
        privacyContent: privacyTranslations.en || '',
        privacyTranslations,
        privacyUpdatedAt: legal.privacyUpdatedAt ? new Date(legal.privacyUpdatedAt).toISOString() : null,
        defaults: getAllDefaultLegalDocs(siteName),
      },
    };
  }, 30);
}

async function updateLegalSettings(data, req) {
  const lockKey = 'admin:settings:lock';
  const lockToken = await acquireLock(lockKey, 3000);
  if (!lockToken) throw AppError.conflict('ERR_OPERATION_IN_PROGRESS');

  try {
    const payload = data.legal || data;
    const settings = await getOrCreateSettings();
    const orig = settings.legal?.toObject ? settings.legal.toObject() : (settings.legal || {});
    const now = new Date();
    const changes = {};

    let termsMap = toTranslationsObject(orig.termsTranslations, orig.termsContent);
    let termsUpdatedAt = orig.termsUpdatedAt || null;
    let privacyMap = toTranslationsObject(orig.privacyTranslations, orig.privacyContent);
    let privacyUpdatedAt = orig.privacyUpdatedAt || null;

    if (payload.termsContent !== undefined) {
      const res = applyTranslationsPatch(termsMap, { en: payload.termsContent }, changes, 'terms');
      termsMap = res.next;
      if (res.mutated) termsUpdatedAt = Object.keys(termsMap).length > 0 ? now : null;
    }
    if (payload.termsTranslations) {
      const res = applyTranslationsPatch(termsMap, payload.termsTranslations, changes, 'terms');
      termsMap = res.next;
      if (res.mutated) termsUpdatedAt = Object.keys(termsMap).length > 0 ? now : null;
    }
    if (payload.privacyContent !== undefined) {
      const res = applyTranslationsPatch(privacyMap, { en: payload.privacyContent }, changes, 'privacy');
      privacyMap = res.next;
      if (res.mutated) privacyUpdatedAt = Object.keys(privacyMap).length > 0 ? now : null;
    }
    if (payload.privacyTranslations) {
      const res = applyTranslationsPatch(privacyMap, payload.privacyTranslations, changes, 'privacy');
      privacyMap = res.next;
      if (res.mutated) privacyUpdatedAt = Object.keys(privacyMap).length > 0 ? now : null;
    }

    settings.legal = {
      termsContent: termsMap.en || '',
      termsTranslations: termsMap,
      termsUpdatedAt,
      privacyContent: privacyMap.en || '',
      privacyTranslations: privacyMap,
      privacyUpdatedAt,
    };
    settings.markModified('legal');
    await settings.save();
    await clearSettingsCache();
    await Promise.allSettled([
      deleteCache('admin:settings:legal'),
      deleteCache('admin:settings'),
      deleteCache('api:config'),
      deleteCache('api:legal'),
      deleteCache('api:legal:raw'),
    ]);

    await writeAudit(req, 'admin.settings.update.legal', 'settings', 'legal', { changes });
    return getLegalSettings();
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

module.exports = { getLegalSettings, updateLegalSettings };
