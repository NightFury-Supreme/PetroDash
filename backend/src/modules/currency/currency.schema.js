const { z } = require('zod');
const { strictBoolean } = require('../../lib/zodHelpers');
const { isKnownSupportedCurrency } = require('../../config/currencies');

const currencyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine(isKnownSupportedCurrency, { message: 'ERR_INVALID_CURRENCY' });

const multiCurrencySchema = z.object({
  enabled: strictBoolean.optional(),
  autoUpdateRates: strictBoolean.optional(),
  fxMarkupPercent: z.coerce.number().finite().min(0).max(25).optional(),
  roundingMode: z.enum(['standard', 'nearest_integer', 'ending_99']).optional(),
  countryDetection: strictBoolean.optional(),
  enabledCurrencies: z.array(currencyCodeSchema).min(1).max(40).optional(),
  currencyGateways: z
    .record(
      z.string().trim().toUpperCase().refine(isKnownSupportedCurrency, { message: 'ERR_INVALID_CURRENCY' }),
      z.object({
        paypal: strictBoolean.optional(),
        razorpay: strictBoolean.optional(),
      })
    )
    .optional(),
  manualRates: z
    .record(
      z.string().trim().toUpperCase().refine(isKnownSupportedCurrency, { message: 'ERR_INVALID_CURRENCY' }),
      z.union([z.null(), z.coerce.number().finite().positive().max(10000000)])
    )
    .optional(),
});

const refreshRatesSchema = z.object({
  force: strictBoolean.optional(),
  baseCurrency: currencyCodeSchema.optional(),
});

module.exports = {
  currencyCodeSchema,
  multiCurrencySchema,
  refreshRatesSchema,
};
