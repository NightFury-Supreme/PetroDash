const express = require('express');
const { requireAdmin, requireStaff } = require('../../middleware/auth');
const { createRateLimiter } = require('../../middleware/rateLimit');
const serversAdminController = require('../../modules/admin/servers/servers.admin.controller');
const serversAdminRuntimeController = require('../../modules/admin/servers/servers.admin.runtime.controller');
const { createServerManageRouter } = require('../../modules/server/manage/manage.routes');
const { validateObjectId } = require('../../middleware/validateObjectId');

const router = express.Router();

router.get('/', requireStaff, serversAdminController.listServers);
router.get('/queue', requireStaff, serversAdminController.listQueuedServers);
router.get('/filters', requireStaff, serversAdminController.getFilterOptions);
router.delete('/queue/clear', requireAdmin, serversAdminController.clearQueue);
router.get('/:id', requireStaff, serversAdminController.getServerDetails);
router.get('/:id/resources', requireStaff, createRateLimiter(60, 60 * 1000, { prefix: 'rl:admin:srv:resources:' }), serversAdminRuntimeController.getServerResources);
router.post('/:id/power', requireStaff, createRateLimiter(20, 60 * 1000, { prefix: 'rl:admin:srv:power:' }), serversAdminRuntimeController.sendServerPower);
router.post('/:id/command', requireAdmin, createRateLimiter(30, 60 * 1000, { prefix: 'rl:admin:srv:command:' }), serversAdminRuntimeController.sendServerCommand);
router.get('/:id/websocket', requireAdmin, createRateLimiter(20, 60 * 1000, { prefix: 'rl:admin:srv:ws:' }), serversAdminRuntimeController.getServerWebsocket);
router.patch('/:id', requireAdmin, serversAdminController.updateServer);
router.delete('/:id', requireAdmin, serversAdminController.deleteServer);
router.post('/:id/suspend', requireStaff, serversAdminController.suspendServer);
router.post('/:id/unsuspend', requireStaff, serversAdminController.unsuspendServer);
router.post('/:id/renew', requireAdmin, createRateLimiter(30, 60 * 1000, { prefix: 'rl:admin:srv:renew:' }), serversAdminController.renewServer);
router.use('/:id', requireStaff, validateObjectId('id', 'server'), createServerManageRouter({ isAdmin: true }));

module.exports = router;
