const express = require('express');
const { requireAdmin } = require('../../middleware/auth');
const controller = require('./billing.controller');
const { getBillingSettingsHandler, updateBillingSettingsHandler } = require('../admin/settings/settings.controller');

const router = express.Router();

router.get('/overview', requireAdmin, controller.getAdminOverview);
router.get('/settings', requireAdmin, getBillingSettingsHandler);
router.patch('/settings', requireAdmin, updateBillingSettingsHandler);
router.post('/servers/:id/mode', requireAdmin, controller.convertServerMode);

module.exports = router;
