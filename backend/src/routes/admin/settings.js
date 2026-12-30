const express = require('express');
const { requireAdmin } = require('../../middleware/auth');
const { createRateLimiter } = require('../../middleware/rateLimit');
const {
  getBrandSettingsHandler,
  updateBrandSettingsHandler,
  getLocalizationSettingsHandler,
  updateLocalizationSettingsHandler,
  refreshExchangeRatesHandler,
  getAuthSettingsHandler,
  updateAuthSettingsHandler,
  getEmailSettingsHandler,
  updateEmailSettingsHandler,
  getResourcesSettingsHandler,
  updateResourcesSettingsHandler,
  getReferralsSettingsHandler,
  updateReferralsSettingsHandler,
  getAdSenseSettingsHandler,
  updateAdSenseSettingsHandler,
  getPayPalSettingsHandler,
  updatePayPalSettingsHandler,
  getRazorpaySettingsHandler,
  updateRazorpaySettingsHandler,
  getBillingSettingsHandler,
  updateBillingSettingsHandler,
  getLegalSettingsHandler,
  updateLegalSettingsHandler,
  getPurgeSettingsHandler,
  updatePurgeSettingsHandler,
  runPurgeHandler,
} = require('../../modules/admin/settings');

const router = express.Router();

const settingsRateLimiter = createRateLimiter(50, 15 * 60 * 1000, { prefix: 'rl:admin:settings:' });
router.use('/', settingsRateLimiter);

router.get('/brand', requireAdmin, getBrandSettingsHandler);
router.patch('/brand', requireAdmin, updateBrandSettingsHandler);

router.get('/localization', requireAdmin, getLocalizationSettingsHandler);
router.patch('/localization', requireAdmin, updateLocalizationSettingsHandler);
router.post('/localization/refresh-rates', requireAdmin, refreshExchangeRatesHandler);

router.get('/auth', requireAdmin, getAuthSettingsHandler);
router.patch('/auth', requireAdmin, updateAuthSettingsHandler);

router.get('/email', requireAdmin, getEmailSettingsHandler);
router.patch('/email', requireAdmin, updateEmailSettingsHandler);

router.get('/resources', requireAdmin, getResourcesSettingsHandler);
router.patch('/resources', requireAdmin, updateResourcesSettingsHandler);

router.get('/referrals', requireAdmin, getReferralsSettingsHandler);
router.patch('/referrals', requireAdmin, updateReferralsSettingsHandler);

router.get('/adsense', requireAdmin, getAdSenseSettingsHandler);
router.patch('/adsense', requireAdmin, updateAdSenseSettingsHandler);

router.get('/paypal', requireAdmin, getPayPalSettingsHandler);
router.patch('/paypal', requireAdmin, updatePayPalSettingsHandler);

router.get('/razorpay', requireAdmin, getRazorpaySettingsHandler);
router.patch('/razorpay', requireAdmin, updateRazorpaySettingsHandler);

router.get('/billing', requireAdmin, getBillingSettingsHandler);
router.patch('/billing', requireAdmin, updateBillingSettingsHandler);

router.get('/legal', requireAdmin, getLegalSettingsHandler);
router.patch('/legal', requireAdmin, updateLegalSettingsHandler);

const purgeRunRateLimiter = createRateLimiter(10, 15 * 60 * 1000, { prefix: 'rl:admin:settings:purge:' });
router.get('/purge', requireAdmin, getPurgeSettingsHandler);
router.patch('/purge', requireAdmin, updatePurgeSettingsHandler);
router.post('/purge/run', requireAdmin, purgeRunRateLimiter, runPurgeHandler);

module.exports = router;
