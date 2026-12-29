const PAYPAL_SUPPORTED_CURRENCIES = new Set([
  'AUD', 'BRL', 'CAD', 'CNY', 'CZK', 'DKK', 'EUR', 'HKD', 'HUF', 'ILS',
  'JPY', 'MYR', 'MXN', 'TWD', 'NZD', 'NOK', 'PHP', 'PLN', 'GBP', 'SGD',
  'SEK', 'CHF', 'THB', 'USD',
]);

const RAZORPAY_SUPPORTED_CURRENCIES = new Set([
  'AED', 'AUD', 'BRL', 'CAD', 'CHF', 'CZK', 'DKK', 'EGP', 'EUR', 'GBP',
  'HKD', 'HUF', 'IDR', 'ILS', 'INR', 'JPY', 'KRW', 'MXN', 'MYR', 'NOK',
  'NZD', 'PHP', 'PLN', 'RON', 'SAR', 'SEK', 'SGD', 'THB', 'TRY', 'TWD',
  'USD', 'VND', 'ZAR',
]);

const ZERO_DECIMAL_CURRENCIES = new Set(['HUF', 'JPY', 'KRW', 'TWD', 'VND']);
const THREE_DECIMAL_CURRENCIES = new Set(['BHD', 'IQD', 'JOD', 'KWD', 'OMR', 'TND']);

const CURRENCY_CATALOG = [
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ' },
  { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩' },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF' },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$' },
  { code: 'SEK', name: 'Swedish Krona', symbol: 'kr' },
  { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr' },
  { code: 'DKK', name: 'Danish Krone', symbol: 'kr' },
  { code: 'PLN', name: 'Polish Złoty', symbol: 'zł' },
  { code: 'CZK', name: 'Czech Koruna', symbol: 'Kč' },
  { code: 'HUF', name: 'Hungarian Forint', symbol: 'Ft' },
  { code: 'RON', name: 'Romanian Leu', symbol: 'lei' },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺' },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$' },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$' },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R' },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£' },
  { code: 'ILS', name: 'Israeli Shekel', symbol: '₪' },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$' },
  { code: 'TWD', name: 'New Taiwan Dollar', symbol: 'NT$' },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM' },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱' },
  { code: 'THB', name: 'Thai Baht', symbol: '฿' },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp' },
  { code: 'VND', name: 'Vietnamese Dong', symbol: '₫' },
];

const SUPPORTED_CURRENCY_CODES = new Set(CURRENCY_CATALOG.map((c) => c.code));
const CURRENCY_META_MAP = new Map(CURRENCY_CATALOG.map((c) => [c.code, c]));

const COUNTRY_CURRENCY_MAP = {
  IN: 'INR', US: 'USD', CA: 'CAD', GB: 'GBP', AU: 'AUD', NZ: 'NZD',
  JP: 'JPY', CN: 'CNY', KR: 'KRW', SG: 'SGD', HK: 'HKD', TW: 'TWD',
  MY: 'MYR', PH: 'PHP', TH: 'THB', ID: 'IDR', VN: 'VND', AE: 'AED',
  SA: 'SAR', EG: 'EGP', IL: 'ILS', TR: 'TRY', ZA: 'ZAR', BR: 'BRL',
  MX: 'MXN', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN',
  CZ: 'CZK', HU: 'HUF', RO: 'RON',
  AT: 'EUR', BE: 'EUR', CY: 'EUR', DE: 'EUR', EE: 'EUR', ES: 'EUR',
  FI: 'EUR', FR: 'EUR', GR: 'EUR', HR: 'EUR', IE: 'EUR', IT: 'EUR',
  LT: 'EUR', LU: 'EUR', LV: 'EUR', MT: 'EUR', NL: 'EUR', PT: 'EUR',
  SI: 'EUR', SK: 'EUR',
};

const DEFAULT_CURRENCY = 'USD';
const RAZORPAY_MIN_SUBUNITS = 100;
const DEFAULT_ENABLED_CURRENCIES = ['USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'JPY'];

const DEFAULT_MULTICURRENCY_SETTINGS = {
  enabled: true,
  autoUpdateRates: true,
  fxMarkupPercent: 0,
  roundingMode: 'standard',
  countryDetection: true,
  enabledCurrencies: [...DEFAULT_ENABLED_CURRENCIES],
  manualRates: {},
  cachedRates: {},
  ratesBaseCurrency: DEFAULT_CURRENCY,
  ratesUpdatedAt: null,
  ratesSource: '',
};

function normalizeCurrencyCode(currency, fallback = DEFAULT_CURRENCY) {
  const code = String(currency || '').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : fallback;
}

function getCurrencyDecimals(currency = DEFAULT_CURRENCY) {
  const curr = normalizeCurrencyCode(currency);
  if (ZERO_DECIMAL_CURRENCIES.has(curr)) return 0;
  if (THREE_DECIMAL_CURRENCIES.has(curr)) return 3;
  return 2;
}

function getCurrencyMeta(currency = DEFAULT_CURRENCY) {
  const code = normalizeCurrencyCode(currency);
  const found = CURRENCY_META_MAP.get(code);
  return {
    code,
    name: found?.name || code,
    symbol: found?.symbol || code,
    decimals: getCurrencyDecimals(code),
  };
}

function getCurrencyForCountry(countryCode) {
  const cc = String(countryCode || '').trim().toUpperCase();
  return COUNTRY_CURRENCY_MAP[cc] || null;
}

function isPayPalSupported(currency) {
  if (!currency || typeof currency !== 'string') return false;
  return PAYPAL_SUPPORTED_CURRENCIES.has(currency.toUpperCase().trim());
}

function isRazorpaySupported(currency) {
  if (!currency || typeof currency !== 'string') return false;
  return RAZORPAY_SUPPORTED_CURRENCIES.has(currency.toUpperCase().trim());
}

function isKnownSupportedCurrency(currency) {
  return SUPPORTED_CURRENCY_CODES.has(normalizeCurrencyCode(currency, ''));
}

function roundCurrencyAmount(amount, currency = DEFAULT_CURRENCY, roundingMode = 'standard') {
  const curr = normalizeCurrencyCode(currency);
  const decimals = getCurrencyDecimals(curr);
  const factor = 10 ** decimals;
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return 0;
  if (roundingMode === 'nearest_integer') {
    return Math.max(1, Math.round(num));
  }
  if (roundingMode === 'ending_99' && decimals === 2) {
    const floored = Math.floor(num);
    const candidate = floored + 0.99;
    return Number((candidate < num ? floored + 1.99 : candidate).toFixed(2));
  }
  return Number((Math.round((num + Number.EPSILON) * factor) / factor).toFixed(decimals));
}

function toRazorpaySubunits(amount, currency = DEFAULT_CURRENCY) {
  const decimals = getCurrencyDecimals(currency);
  const factor = 10 ** decimals;
  return Math.round((Number(amount) || 0) * factor);
}

function formatCurrencyAmount(amount, currency = DEFAULT_CURRENCY) {
  const curr = normalizeCurrencyCode(currency);
  const decimals = getCurrencyDecimals(curr);
  const num = Number(amount) || 0;
  return num.toFixed(decimals);
}

module.exports = {
  PAYPAL_SUPPORTED_CURRENCIES,
  RAZORPAY_SUPPORTED_CURRENCIES,
  ZERO_DECIMAL_CURRENCIES,
  THREE_DECIMAL_CURRENCIES,
  CURRENCY_CATALOG,
  SUPPORTED_CURRENCY_CODES,
  COUNTRY_CURRENCY_MAP,
  DEFAULT_CURRENCY,
  RAZORPAY_MIN_SUBUNITS,
  DEFAULT_ENABLED_CURRENCIES,
  DEFAULT_MULTICURRENCY_SETTINGS,
  normalizeCurrencyCode,
  getCurrencyDecimals,
  getCurrencyMeta,
  getCurrencyForCountry,
  isPayPalSupported,
  isRazorpaySupported,
  isKnownSupportedCurrency,
  roundCurrencyAmount,
  toRazorpaySubunits,
  formatCurrencyAmount,
};
