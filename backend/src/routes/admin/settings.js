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
} = require('../../modules/admin/settings');

const router = express.Router();

const settingsRateLimiter = createRateLimiter(50, 15 * 60 * 1000);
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

module.exports = router;
