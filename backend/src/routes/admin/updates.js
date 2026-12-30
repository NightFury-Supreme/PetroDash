const express = require('express');
const { requireAdmin } = require('../../middleware/auth');
const { createRateLimiter } = require('../../middleware/rateLimit');
const updatesController = require('../../modules/admin/updates/updates.controller');

const router = express.Router();

const updatesRateLimiter = createRateLimiter(600, 15 * 60 * 1000, { prefix: 'rl:admin:updates:' });
router.use(updatesRateLimiter);

router.get('/check', requireAdmin, updatesController.checkUpdates);
router.get('/status', requireAdmin, updatesController.getUpdateStatusHandler);
router.get('/settings', requireAdmin, updatesController.getUpdateSettingsHandler);
router.patch('/settings', requireAdmin, updatesController.updateUpdateSettingsHandler);
router.post(
  '/apply',
  requireAdmin,
  createRateLimiter(10, 60 * 60 * 1000, { prefix: 'rl:admin:updates:apply:' }),
  updatesController.applyUpdateHandler
);

module.exports = router;
