const geoip = require('geoip-lite');
const { resolveClientIp } = require('../../utils/clientInfo');
const { getCurrencyForCountry } = require('../../config/currencies');

function detectCountryCode(req) {
  const cfCountry = String(req?.header?.('cf-ipcountry') || '').trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(cfCountry) && cfCountry !== 'XX' && cfCountry !== 'T1') return cfCountry;
  try {
    const ip = resolveClientIp(req, {});
    if (ip && ip !== '127.0.0.1' && ip !== '::1' && ip !== 'unknown') {
      const lookup = geoip.lookup(ip);
      if (lookup?.country && /^[A-Z]{2}$/.test(lookup.country)) return lookup.country;
    }
  } catch (err) {
    process.stderr.write(`[Currency] GeoIP lookup failed: ${err?.message || err}\n`);
  }
  const acceptLang = String(req?.header?.('accept-language') || '');
  const match = acceptLang.match(/-[A-Z]{2}\b/i);
  if (match) return match[0].slice(1).toUpperCase();
  return null;
}

function suggestCurrencyFromRequest(req, cfg, availableCodes) {
  if (!cfg.countryDetection) return cfg.baseCurrency;
  const country = detectCountryCode(req);
  const candidate = country ? getCurrencyForCountry(country) : null;
  if (candidate && availableCodes.includes(candidate)) return candidate;
  return availableCodes.includes(cfg.baseCurrency) ? cfg.baseCurrency : (availableCodes[0] || cfg.baseCurrency);
}

module.exports = {
  detectCountryCode,
  suggestCurrencyFromRequest,
};
