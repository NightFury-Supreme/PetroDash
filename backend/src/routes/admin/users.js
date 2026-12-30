const express = require('express');
const { requireAdmin, requireStaff } = require('../../middleware/auth');
const { handleAvatarUpload } = require('../../middleware/avatarUpload');
const { usersAdminController: controller } = require('../../modules/admin/users');

const router = express.Router();

router.get('/', requireStaff, controller.listUsers);
router.get('/:id', requireStaff, controller.getUser);
router.get('/:id/activity', requireStaff, controller.getUserActivity);
router.patch('/:id', requireAdmin, controller.updateUser);
router.post('/:id/picture/upload', requireAdmin, handleAvatarUpload('avatar'), controller.uploadUserAvatar);
router.delete('/:id/picture', requireAdmin, controller.resetUserAvatar);
router.post('/:id/ban', requireStaff, controller.banUser);
router.delete('/:id', requireAdmin, controller.deleteUser);
router.delete('/:id/servers/:serverId', requireAdmin, controller.deleteServer);
router.get('/:id/servers/:serverId', requireStaff, controller.getServer);
router.patch('/:id/servers/:serverId', requireAdmin, controller.updateServer);
router.post('/:id/plans', requireAdmin, controller.addPlan);
router.delete('/:id/plans/:planId', requireAdmin, controller.cancelPlans);
router.delete('/:id/plans/instance/:instanceId', requireAdmin, controller.cancelPlanInstance);
router.get('/:id/sessions', requireStaff, controller.getUserSessions);
router.delete('/:id/sessions/:sessionId', requireStaff, controller.revokeUserSession);
router.delete('/:id/sessions', requireStaff, controller.revokeAllUserSessions);
router.post('/:id/2fa/reset', requireAdmin, controller.resetUser2FA);
router.post('/:id/email/verify', requireStaff, controller.verifyUserEmail);
router.delete('/:id/oauth/:provider', requireAdmin, controller.unlinkUserOAuth);

module.exports = router;
