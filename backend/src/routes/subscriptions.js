const express = require('express');
const { createRateLimiter } = require('../middleware/rateLimit');
const { requireAuth } = require('../middleware/auth');
const { validateObjectId } = require('../middleware/validateObjectId');
const controller = require('../modules/subscriptions/subscriptions.controller');

const listLimiter = createRateLimiter(30, 60 * 1000, { prefix: 'rl:sub:list:' });
const createLimiter = createRateLimiter(5, 60 * 1000, { prefix: 'rl:sub:create:' });
const actionLimiter = createRateLimiter(10, 60 * 1000, { prefix: 'rl:sub:action:' });

const router = express.Router();

router.get('/', requireAuth, listLimiter, controller.list.bind(controller));
router.post('/', requireAuth, createLimiter, controller.create.bind(controller));
router.post('/confirm', requireAuth, actionLimiter, controller.confirm.bind(controller));
router.post('/:id/pause', requireAuth, actionLimiter, validateObjectId('id', 'subscription'), controller.pause.bind(controller));
router.post('/:id/resume', requireAuth, actionLimiter, validateObjectId('id', 'subscription'), controller.resume.bind(controller));
router.post('/:id/upgrade', requireAuth, createLimiter, validateObjectId('id', 'subscription'), controller.upgrade.bind(controller));
router.post('/:id/cancel', requireAuth, createLimiter, validateObjectId('id', 'subscription'), controller.cancel.bind(controller));

module.exports = router;
