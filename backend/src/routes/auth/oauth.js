const express = require('express');
const { requireAuth } = require('../../middleware/auth');
const { loginRateLimit, createRateLimiter } = require('../../middleware/rateLimit');
const { authOAuthController, reconfigureStrategies } = require('../../modules/auth');

const router = express.Router();
const oauthCallbackLimiter = createRateLimiter(30, 15 * 60 * 1000, { prefix: 'rl:oauth:cb:' });
const oauthExchangeLimiter = createRateLimiter(30, 15 * 60 * 1000, { prefix: 'rl:oauth:exchange:' });
const oauthLinkLimiter = createRateLimiter(15, 15 * 60 * 1000, { prefix: 'rl:oauth:link:' });

router.get('/discord', loginRateLimit, authOAuthController.initiateDiscord);
router.get('/discord/callback', oauthCallbackLimiter, authOAuthController.authenticateDiscord, authOAuthController.callbackDiscord);
router.get('/google', loginRateLimit, authOAuthController.initiateGoogle);
router.get('/google/callback', oauthCallbackLimiter, authOAuthController.authenticateGoogle, authOAuthController.callbackGoogle);
router.post('/:provider/link', requireAuth, oauthLinkLimiter, authOAuthController.createLinkTicket);
router.get('/:provider/link/start', oauthLinkLimiter, authOAuthController.startLink);
router.delete('/:provider/link', requireAuth, oauthLinkLimiter, authOAuthController.unlinkProvider);
router.post('/exchange', oauthExchangeLimiter, authOAuthController.exchangeCode);

module.exports = { router, reconfigureStrategies };
