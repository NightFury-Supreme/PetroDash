const express = require('express');
const { requireStaff } = require('../../middleware/auth');
const statsController = require('../../modules/admin/stats/stats.controller');

const router = express.Router();

router.get('/', requireStaff, statsController.getStats);

module.exports = router;
