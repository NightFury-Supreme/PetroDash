const express = require('express');
const { requireAdmin } = require('../../middleware/auth');
const { validateObjectId } = require('../../middleware/validateObjectId');
const controller = require('./subscriptions.admin.controller');

const router = express.Router();

router.get('/', requireAdmin, controller.listHandler);
router.post('/:id/pause', requireAdmin, validateObjectId('id', 'subscription'), controller.pauseHandler);
router.post('/:id/resume', requireAdmin, validateObjectId('id', 'subscription'), controller.resumeHandler);
router.post('/:id/cancel', requireAdmin, validateObjectId('id', 'subscription'), controller.cancelHandler);

module.exports = router;
