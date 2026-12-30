const LEGAL_LOCALES = [
  'en', 'es', 'fr', 'de', 'pt', 'it', 'nl', 'pl', 'ru', 'tr',
  'ar', 'hi', 'th', 'vi', 'id', 'zh', 'ja', 'ko',
];

const LEGAL_LOCALE_SET = new Set(LEGAL_LOCALES);

const DEFAULT_DOCS = {
  en: require('./en'),
  es: require('./es'),
  fr: require('./fr'),
  de: require('./de'),
  pt: require('./pt'),
  it: require('./it'),
  nl: require('./nl'),
  pl: require('./pl'),
  ru: require('./ru'),
  tr: require('./tr'),
  ar: require('./ar'),
  hi: require('./hi'),
  th: require('./th'),
  vi: require('./vi'),
  id: require('./id'),
  zh: require('./zh'),
  ja: require('./ja'),
  ko: require('./ko'),
};

function normalizeLegalLocale(raw) {
  const code = String(raw || '').trim().toLowerCase().split(/[-_]/)[0];
  return LEGAL_LOCALE_SET.has(code) ? code : 'en';
}

function isValidLegalLocale(raw) {
  return LEGAL_LOCALE_SET.has(String(raw || '').trim().toLowerCase());
}

function interpolateSiteName(markdown, siteName) {
  const safeName = String(siteName || 'PteroDash').trim() || 'PteroDash';
  return String(markdown || '').replace(/\{\{siteName\}\}/g, safeName);
}

function toTranslationsObject(raw, legacyEnContent) {
  const out = {};
  if (raw) {
    const entries = raw instanceof Map ? raw.entries() : Object.entries(raw);
    for (const [key, val] of entries) {
      const code = String(key || '').trim().toLowerCase();
      if (!LEGAL_LOCALE_SET.has(code)) continue;
      const text = String(val || '').replace(/\r\n/g, '\n');
      if (text.trim()) out[code] = text;
    }
  }
  const legacy = String(legacyEnContent || '').replace(/\r\n/g, '\n');
  if (!out.en && legacy.trim()) out.en = legacy;
  return out;
}

function getDefaultLegalDoc(type, locale, siteName) {
  if (type !== 'terms' && type !== 'privacy') return '';
  const code = normalizeLegalLocale(locale);
  const template = DEFAULT_DOCS[code]?.[type] || DEFAULT_DOCS.en[type] || '';
  return interpolateSiteName(template, siteName);
}

function getAllDefaultLegalDocs(siteName) {
  const terms = {};
  const privacy = {};
  for (const code of LEGAL_LOCALES) {
    terms[code] = getDefaultLegalDoc('terms', code, siteName);
    privacy[code] = getDefaultLegalDoc('privacy', code, siteName);
  }
  return { terms, privacy };
}

function resolveLegalDocument({ translations, legacyContent, updatedAt }, type, requestedLocale, siteName) {
  const locale = normalizeLegalLocale(requestedLocale);
  const map = toTranslationsObject(translations, legacyContent);
  const customLocales = LEGAL_LOCALES.filter((code) => Boolean(map[code]?.trim()));
  const isoDate = updatedAt ? new Date(updatedAt).toISOString() : null;

  if (map[locale]?.trim()) {
    return {
      content: interpolateSiteName(map[locale], siteName),
      updatedAt: isoDate,
      source: 'custom',
      requestedLocale: locale,
      resolvedLocale: locale,
      isFallbackLocale: false,
      customLocales,
    };
  }
  if (map.en?.trim()) {
    return {
      content: interpolateSiteName(map.en, siteName),
      updatedAt: isoDate,
      source: 'custom',
      requestedLocale: locale,
      resolvedLocale: 'en',
      isFallbackLocale: locale !== 'en',
      customLocales,
    };
  }
  return {
    content: getDefaultLegalDoc(type, locale, siteName),
    updatedAt: null,
    source: 'default',
    requestedLocale: locale,
    resolvedLocale: locale,
    isFallbackLocale: false,
    customLocales,
  };
}

module.exports = {
  LEGAL_LOCALES,
  normalizeLegalLocale,
  isValidLegalLocale,
  interpolateSiteName,
  toTranslationsObject,
  getDefaultLegalDoc,
  getAllDefaultLegalDocs,
  resolveLegalDocument,
};
