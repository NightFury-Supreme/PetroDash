const express = require('express');
const { getPublicSettings } = require('../lib/settings');
const { createRateLimiter } = require('../middleware/rateLimit');
const { getOrSetCache } = require('../lib/redis');
const { setPublicCache } = require('../utils/controllerHelpers');
const {
  normalizeLegalLocale,
  toTranslationsObject,
  resolveLegalDocument,
} = require('../config/legalDefaults');
const AppError = require('../utils/AppError');

const router = express.Router();
router.use(createRateLimiter(300, 15 * 60 * 1000, { prefix: 'rl:legal:' }));

async function loadRawLegalSettings() {
  return getOrSetCache('api:legal:raw', async () => {
    const settings = await getPublicSettings();
    const legal = settings?.legal || {};
    return {
      siteName: settings?.siteName || 'PteroDash',
      siteIcon: settings?.siteIcon || '',
      terms: {
        translations: toTranslationsObject(legal.termsTranslations, legal.termsContent),
        legacyContent: String(legal.termsContent || ''),
        updatedAt: legal.termsUpdatedAt ? new Date(legal.termsUpdatedAt).toISOString() : null,
      },
      privacy: {
        translations: toTranslationsObject(legal.privacyTranslations, legal.privacyContent),
        legacyContent: String(legal.privacyContent || ''),
        updatedAt: legal.privacyUpdatedAt ? new Date(legal.privacyUpdatedAt).toISOString() : null,
      },
    };
  }, 300);
}

router.get('/', async (req, res, next) => {
  try {
    const locale = normalizeLegalLocale(req.query.locale);
    const raw = await loadRawLegalSettings();
    setPublicCache(res, 30, 60);
    return res.json({
      siteName: raw.siteName,
      siteIcon: raw.siteIcon,
      locale,
      terms: resolveLegalDocument(raw.terms, 'terms', locale, raw.siteName),
      privacy: resolveLegalDocument(raw.privacy, 'privacy', locale, raw.siteName),
    });
  } catch (error) {
    next(error instanceof AppError ? error : AppError.internal('Failed to load legal documents', 'ERR_INTERNAL_SERVER'));
  }
});

router.get('/:type', async (req, res, next) => {
  try {
    const type = String(req.params.type || '').trim().toLowerCase();
    if (type !== 'terms' && type !== 'privacy') {
      return next(AppError.notFound('Legal document not found', 'ERR_NOT_FOUND'));
    }
    const locale = normalizeLegalLocale(req.query.locale);
    const raw = await loadRawLegalSettings();
    const doc = resolveLegalDocument(raw[type], type, locale, raw.siteName);
    setPublicCache(res, 30, 60);
    return res.json({
      type,
      siteName: raw.siteName,
      siteIcon: raw.siteIcon,
      ...doc,
    });
  } catch (error) {
    next(error instanceof AppError ? error : AppError.internal('Failed to load legal document', 'ERR_INTERNAL_SERVER'));
  }
});

module.exports = router;
