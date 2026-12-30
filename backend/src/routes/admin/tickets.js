const express = require('express');
const { requireAdmin, requireStaff } = require('../../middleware/auth');
const { createRateLimiter } = require('../../middleware/rateLimit');
const { ticketsController } = require('../../modules/admin/tickets');

const router = express.Router();

router.get('/counts', requireStaff, ticketsController.getCounts);
router.get('/', requireStaff, ticketsController.listTickets);
router.get('/:id/messages', requireStaff, ticketsController.getMessages);
router.get('/:id', requireStaff, ticketsController.getTicket);
router.post('/:id/messages', requireStaff, createRateLimiter(30, 60 * 1000, { prefix: 'rl:admin:ticket:msg:' }), ticketsController.addMessage);
router.patch('/:id', requireStaff, createRateLimiter(30, 60 * 1000, { prefix: 'rl:admin:ticket:update:' }), ticketsController.updateTicket);
router.delete('/:id', requireAdmin, createRateLimiter(20, 60 * 1000, { prefix: 'rl:admin:ticket:delete:' }), ticketsController.deleteTicket);

router.get('/settings/categories', requireStaff, ticketsController.getCategories);
router.get('/settings/categories/usage', requireStaff, ticketsController.getCategoryUsage);
router.patch('/settings/categories', requireAdmin, createRateLimiter(10, 60 * 1000, { prefix: 'rl:admin:ticket:categories:' }), ticketsController.updateCategories);

module.exports = router;
