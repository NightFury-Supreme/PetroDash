const express = require('express');
const { z } = require('zod');
const { createRateLimiter } = require('../../middleware/rateLimit');
const { resolveOptionalUserId } = require('../../middleware/auth');
const User = require('../../models/User');
const { buildIdFilter } = require('../../utils/publicId');
const { getSettings } = require('../../lib/settings');
const {
  getAvailableCheckoutCurrencies,
  getMultiCurrencyConfig,
  getActiveGatewayStates,
  getCompatibleGatewaysForCurrency,
  convertFromBase,
} = require('./currency.service');
const AppError = require('../../utils/AppError');

const router = express.Router();
router.use(createRateLimiter(120, 60 * 1000, { prefix: 'rl:currency:' }));

const quoteQuerySchema = z.object({
  amount: z.coerce.number().finite().min(0).max(1000000),
  currency: z.string().trim().min(3).max(3).optional(),
});

router.get('/options', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('Vary', 'CF-IPCountry, Accept-Language, Authorization');
    const settings = await getSettings();
    const result = getAvailableCheckoutCurrencies(settings, req);
    const userId = await resolveOptionalUserId(req);
    let preferredCurrency = null;
    if (userId) {
      const userDoc = await User.findOne(buildIdFilter(userId)).select('preferredCurrency').lean();
      const candidate = String(userDoc?.preferredCurrency || '').toUpperCase();
      if (candidate && result.currencies.some((c) => c.code === candidate)) {
        preferredCurrency = candidate;
      }
    }
    return res.json({
      ...result,
      preferredCurrency,
      suggestedCurrency: preferredCurrency || result.suggestedCurrency,
    });
  } catch (err) {
    return next(err instanceof AppError ? err : AppError.internal('Failed to load currencies', 'ERR_CURRENCY_LOAD_FAILED'));
  }
});

router.get('/quote', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    const parsed = quoteQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid currency quote parameters', 'ERR_INVALID_PAYLOAD', parsed.error.flatten());
    }
    const settings = await getSettings();
    const cfg = getMultiCurrencyConfig(settings);
    const target = (parsed.data.currency || cfg.baseCurrency).toUpperCase();
    if (target !== cfg.baseCurrency && (!cfg.enabled || !cfg.enabledCurrencies.includes(target))) {
      throw AppError.badRequest(`Currency "${target}" is not enabled`, 'ERR_CURRENCY_UNAVAILABLE');
    }
    const quote = convertFromBase(parsed.data.amount, target, settings);
    const gateways = getCompatibleGatewaysForCurrency(quote.chargedCurrency, getActiveGatewayStates(settings), cfg.currencyGateways);
    return res.json({ ...quote, gateways });
  } catch (err) {
    return next(err instanceof AppError ? err : AppError.internal('Failed to calculate currency quote', 'ERR_CURRENCY_QUOTE_FAILED'));
  }
});

module.exports = router;
