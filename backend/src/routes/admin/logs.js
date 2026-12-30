const express = require('express');
const { requireStaff } = require('../../middleware/auth');
const { createRateLimiter } = require('../../middleware/rateLimit');
const { getLogsHandler } = require('../../modules/admin/logs');

const router = express.Router();

const logsRateLimiter = createRateLimiter(100, 15 * 60 * 1000, { prefix: 'rl:admin:logs:' });
router.use('/', logsRateLimiter);

router.get('/', requireStaff, getLogsHandler);

module.exports = router;

