const express = require('express');
const { loginRateLimit, createRateLimiter } = require('../../middleware/rateLimit');
const { authOAuthController, reconfigureStrategies } = require('../../modules/auth');

const router = express.Router();
const oauthCallbackLimiter = createRateLimiter(30, 15 * 60 * 1000, { prefix: 'rl:oauth:cb:' });
const oauthExchangeLimiter = createRateLimiter(30, 15 * 60 * 1000, { prefix: 'rl:oauth:exchange:' });

router.get('/discord', loginRateLimit, authOAuthController.initiateDiscord);
router.get('/discord/callback', oauthCallbackLimiter, authOAuthController.authenticateDiscord, authOAuthController.callbackDiscord);
router.get('/google', loginRateLimit, authOAuthController.initiateGoogle);
router.get('/google/callback', oauthCallbackLimiter, authOAuthController.authenticateGoogle, authOAuthController.callbackGoogle);
router.post('/exchange', oauthExchangeLimiter, authOAuthController.exchangeCode);

module.exports = { router, reconfigureStrategies };
