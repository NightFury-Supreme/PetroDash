const express = require('express');
const { requireAuth } = require('../../middleware/auth');
const {
  createRateLimiter,
  createSecureRateLimiter,
  verificationRateLimit,
} = require('../../middleware/rateLimit');
const profileController = require('./profile.controller');

const router = express.Router();

router.get('/username', createRateLimiter(30, 60 * 1000, { prefix: 'rl:auth:username:' }), profileController.checkUsername);

router.use(requireAuth);

router.patch('/profile', createRateLimiter(15, 60 * 1000, { prefix: 'rl:profile:update:' }), profileController.updateProfile);
router.delete('/profile', createSecureRateLimiter(5, 15 * 60 * 1000, { prefix: 'rl:sec:profile:delete:' }), profileController.deleteAccount);
router.patch('/profile/email', createRateLimiter(5, 60 * 60 * 1000, { prefix: 'rl:profile:email:' }), profileController.initiateEmailChange);
router.post('/profile/email/verify', verificationRateLimit, profileController.verifyEmailChange);
router.patch('/profile/password', createSecureRateLimiter(5, 15 * 60 * 1000, { prefix: 'rl:sec:profile:password:' }), profileController.updatePassword);

router.post('/2fa/setup', createRateLimiter(5, 15 * 60 * 1000, { prefix: 'rl:profile:2fa:setup:' }), profileController.setup2FA);
router.post('/2fa/enable', verificationRateLimit, profileController.verify2FA);
router.post('/2fa/disable', createSecureRateLimiter(5, 15 * 60 * 1000, { prefix: 'rl:sec:profile:2fa:disable:' }), profileController.disable2FA);

router.get('/sessions', profileController.getSessions);
router.delete('/sessions/:id', createRateLimiter(20, 60 * 1000, { prefix: 'rl:profile:session:revoke:' }), profileController.revokeSession);

module.exports = router;
