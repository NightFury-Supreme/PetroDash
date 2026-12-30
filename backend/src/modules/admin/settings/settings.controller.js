const tabsService = require('./settings.tabs.service');
const {
  brandSchema,
  localizationSchema,
  authSchema,
  emailSchema,
  resourcesSchema,
  referralsSchema,
  adsenseSchema,
  paypalSchema,
  razorpaySchema,
  billingSchema,
  legalSchema,
} = require('./settings.schema');
const { refreshRatesSchema } = require('../../currency/currency.schema');
const { purgeSchema, runPurgeSchema } = require('./settings.purge.schema');
const AppError = require('../../../utils/AppError');
const { setPrivateNoCache } = require('../../../utils/controllerHelpers');

function createSettingsGetHandler(getter) {
  return async (_req, res, next) => {
    try {
      const data = await getter();
      setPrivateNoCache(res);
      return res.json(data);
    } catch (error) {
      next(error);
    }
  };
}

function createSettingsUpdateHandler(schema, updater, label, defaultBody) {
  return async (req, res, next) => {
    try {
      const parsed = schema.safeParse(defaultBody !== undefined ? (req.body || defaultBody) : req.body);
      if (!parsed.success) {
        throw AppError.badRequest(
          `Invalid ${label} payload`,
          'ERR_SETTINGS_VALIDATION_FAILED',
          parsed.error.flatten()
        );
      }
      const data = await updater(parsed.data, req);
      return res.json(data);
    } catch (error) {
      next(error);
    }
  };
}

module.exports = {
  getBrandSettingsHandler: createSettingsGetHandler(() => tabsService.getBrandSettings()),
  updateBrandSettingsHandler: createSettingsUpdateHandler(brandSchema, (d, r) => tabsService.updateBrandSettings(d, r), 'brand'),
  getLocalizationSettingsHandler: createSettingsGetHandler(() => tabsService.getLocalizationSettings()),
  updateLocalizationSettingsHandler: createSettingsUpdateHandler(localizationSchema, (d, r) => tabsService.updateLocalizationSettings(d, r), 'localization'),
  refreshExchangeRatesHandler: createSettingsUpdateHandler(refreshRatesSchema, (d, r) => tabsService.triggerExchangeRatesRefresh(d, r), 'refresh', {}),
  getAuthSettingsHandler: createSettingsGetHandler(() => tabsService.getAuthSettings()),
  updateAuthSettingsHandler: createSettingsUpdateHandler(authSchema, (d, r) => tabsService.updateAuthSettings(d, r), 'auth'),
  getEmailSettingsHandler: createSettingsGetHandler(() => tabsService.getEmailSettings()),
  updateEmailSettingsHandler: createSettingsUpdateHandler(emailSchema, (d, r) => tabsService.updateEmailSettings(d, r), 'email'),
  getResourcesSettingsHandler: createSettingsGetHandler(() => tabsService.getResourcesSettings()),
  updateResourcesSettingsHandler: createSettingsUpdateHandler(resourcesSchema, (d, r) => tabsService.updateResourcesSettings(d, r), 'resources'),
  getReferralsSettingsHandler: createSettingsGetHandler(() => tabsService.getReferralsSettings()),
  updateReferralsSettingsHandler: createSettingsUpdateHandler(referralsSchema, (d, r) => tabsService.updateReferralsSettings(d, r), 'referrals'),
  getAdSenseSettingsHandler: createSettingsGetHandler(() => tabsService.getAdSenseSettings()),
  updateAdSenseSettingsHandler: createSettingsUpdateHandler(adsenseSchema, (d, r) => tabsService.updateAdSenseSettings(d, r), 'adsense'),
  getPayPalSettingsHandler: createSettingsGetHandler(() => tabsService.getPayPalSettings()),
  updatePayPalSettingsHandler: createSettingsUpdateHandler(paypalSchema, (d, r) => tabsService.updatePayPalSettings(d, r), 'paypal'),
  getRazorpaySettingsHandler: createSettingsGetHandler(() => tabsService.getRazorpaySettings()),
  updateRazorpaySettingsHandler: createSettingsUpdateHandler(razorpaySchema, (d, r) => tabsService.updateRazorpaySettings(d, r), 'razorpay'),
  getBillingSettingsHandler: createSettingsGetHandler(() => tabsService.getBillingSettings()),
  updateBillingSettingsHandler: createSettingsUpdateHandler(billingSchema, (d, r) => tabsService.updateBillingSettings(d, r), 'billing'),
  getLegalSettingsHandler: createSettingsGetHandler(() => tabsService.getLegalSettings()),
  updateLegalSettingsHandler: createSettingsUpdateHandler(legalSchema, (d, r) => tabsService.updateLegalSettings(d, r), 'legal'),
  getPurgeSettingsHandler: createSettingsGetHandler(() => tabsService.getPurgeSettings()),
  updatePurgeSettingsHandler: createSettingsUpdateHandler(purgeSchema, (d, r) => tabsService.updatePurgeSettings(d, r), 'purge'),
  runPurgeHandler: createSettingsUpdateHandler(runPurgeSchema, (d, r) => tabsService.runManualPurge(d, r), 'purge run'),
};
