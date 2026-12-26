const express = require('express');
const { requireAuth } = require('../../middleware/auth');
const controller = require('./billing.controller');

const router = express.Router();

router.get('/config', requireAuth, controller.getConfig);
router.get('/quote', requireAuth, controller.getQuote);
router.get('/summary', requireAuth, controller.getSummary);
router.get('/transactions', requireAuth, controller.getTransactions);

module.exports = router;
