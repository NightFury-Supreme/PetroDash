const express = require('express');
const { createRateLimiter } = require('../../middleware/rateLimit');
const statusController = require('./status.controller');

const router = express.Router();
const statusStreamLimiter = createRateLimiter(30, 60 * 1000, { prefix: 'rl:status:stream:' });

router.get('/', (req, res, next) => statusController.getSystemStatus(req, res, next));
router.get('/stream', statusStreamLimiter, (req, res, next) => statusController.streamStatus(req, res, next));

module.exports = router;
