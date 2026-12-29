const express = require('express');
const { requireAdmin } = require('../../middleware/auth');
const { createRateLimiter } = require('../../middleware/rateLimit');
const serversAdminController = require('../../modules/admin/servers/servers.admin.controller');
const serversAdminRuntimeController = require('../../modules/admin/servers/servers.admin.runtime.controller');
const { createServerManageRouter } = require('../../modules/server/manage/manage.routes');
const { validateObjectId } = require('../../middleware/validateObjectId');

const router = express.Router();

router.get('/', requireAdmin, serversAdminController.listServers);
router.get('/queue', requireAdmin, serversAdminController.listQueuedServers);
router.delete('/queue/clear', requireAdmin, serversAdminController.clearQueue);
router.get('/:id', requireAdmin, serversAdminController.getServerDetails);
router.get('/:id/resources', requireAdmin, createRateLimiter(60, 60 * 1000), serversAdminRuntimeController.getServerResources);
router.post('/:id/power', requireAdmin, createRateLimiter(20, 60 * 1000), serversAdminRuntimeController.sendServerPower);
router.post('/:id/command', requireAdmin, createRateLimiter(30, 60 * 1000), serversAdminRuntimeController.sendServerCommand);
router.get('/:id/websocket', requireAdmin, createRateLimiter(20, 60 * 1000), serversAdminRuntimeController.getServerWebsocket);
router.patch('/:id', requireAdmin, serversAdminController.updateServer);
router.delete('/:id', requireAdmin, serversAdminController.deleteServer);
router.post('/:id/suspend', requireAdmin, serversAdminController.suspendServer);
router.post('/:id/unsuspend', requireAdmin, serversAdminController.unsuspendServer);
router.post('/:id/renew', requireAdmin, createRateLimiter(30, 60 * 1000), serversAdminController.renewServer);
router.use('/:id', requireAdmin, validateObjectId('id', 'server'), createServerManageRouter({ isAdmin: true }));

module.exports = router;
