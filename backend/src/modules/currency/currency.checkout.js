const AppError = require('../../utils/AppError');
const {
  isPayPalSupported,
  isRazorpaySupported,
  PAYPAL_SUPPORTED_CURRENCIES,
  RAZORPAY_SUPPORTED_CURRENCIES,
  RAZORPAY_MIN_SUBUNITS,
  toRazorpaySubunits,
  normalizeCurrencyCode,
} = require('../../config/currencies');
const { getMultiCurrencyConfig, convertFromBase } = require('./currency.service');

function resolveCheckoutQuote({ baseAmount, requestedCurrency, provider, settings }) {
  const cfg = getMultiCurrencyConfig(settings);
  const rawReq = requestedCurrency !== undefined && requestedCurrency !== null && String(requestedCurrency).trim() !== ''
    ? normalizeCurrencyCode(requestedCurrency, '')
    : cfg.baseCurrency;

  if (!rawReq) {
    throw AppError.badRequest('Invalid currency code', 'ERR_INVALID_CURRENCY');
  }

  if (rawReq !== cfg.baseCurrency) {
    if (!cfg.enabled) {
      throw AppError.badRequest('Multi-currency checkout is disabled', 'ERR_CURRENCY_UNAVAILABLE');
    }
    if (!cfg.enabledCurrencies.includes(rawReq)) {
      throw AppError.badRequest(`Currency "${rawReq}" is not enabled`, 'ERR_CURRENCY_UNAVAILABLE');
    }
  }

  if (provider === 'paypal' && !isPayPalSupported(rawReq)) {
    throw AppError.badRequest(`Currency "${rawReq}" is not supported by PayPal`, 'ERR_UNSUPPORTED_CURRENCY', {
      supportedCurrencies: [...PAYPAL_SUPPORTED_CURRENCIES],
    });
  }
  if (provider === 'razorpay' && !isRazorpaySupported(rawReq)) {
    throw AppError.badRequest(`Currency "${rawReq}" is not supported by Razorpay`, 'ERR_UNSUPPORTED_CURRENCY', {
      supportedCurrencies: [...RAZORPAY_SUPPORTED_CURRENCIES],
    });
  }
  if ((provider === 'paypal' || provider === 'razorpay') && cfg.currencyGateways?.[rawReq]?.[provider] === false) {
    throw AppError.badRequest(`${provider} is disabled for currency "${rawReq}"`, 'ERR_GATEWAY_DISABLED_FOR_CURRENCY');
  }

  const quote = convertFromBase(baseAmount, rawReq, settings);
  if (baseAmount > 0 && quote.chargedAmount <= 0) {
    throw AppError.badRequest('Converted amount must be positive', 'ERR_INVALID_AMOUNT');
  }
  if (baseAmount > 0 && provider === 'razorpay') {
    const subunits = toRazorpaySubunits(quote.chargedAmount, quote.chargedCurrency);
    if (subunits < RAZORPAY_MIN_SUBUNITS) {
      throw AppError.badRequest('Amount is below the Razorpay minimum of 1.00', 'ERR_RAZORPAY_MIN_AMOUNT');
    }
  }
  if (baseAmount > 0 && provider === 'paypal' && quote.chargedAmount < 0.01) {
    throw AppError.badRequest('Amount is below the PayPal minimum', 'ERR_INVALID_AMOUNT');
  }

  const rateTimestamp = quote.rateUpdatedAt ? new Date(quote.rateUpdatedAt) : new Date();
  return {
    quote,
    paymentFields: {
      amount: quote.chargedAmount,
      currency: quote.chargedCurrency,
      baseAmount: quote.baseAmount,
      baseCurrency: quote.baseCurrency,
      exchangeRate: quote.effectiveRate,
      rateTimestamp,
    },
    metaFields: {
      baseAmount: quote.baseAmount,
      baseCurrency: quote.baseCurrency,
      exchangeRate: quote.effectiveRate,
      rawExchangeRate: quote.exchangeRate,
      markupPercent: quote.markupPercent,
      roundingMode: quote.roundingMode,
      rateSource: quote.rateSource,
      rateTimestamp: rateTimestamp.toISOString(),
    },
  };
}

module.exports = { resolveCheckoutQuote };
