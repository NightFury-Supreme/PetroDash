const mongoose = require('mongoose');
const { getClient } = require('../lib/redis');
const { panelRoutes } = require('../modules/panel');
const { router: oauthRoutes } = require('../routes/auth/oauth');
const paypalWebhook = require('../routes/paypalWebhook');

function handleHealthCheck(_req, res) {
  const mongoReady = mongoose.connection.readyState === 1;
  const redis = getClient();
  const redisReady = !redis || redis.status === 'ready' || redis.status === 'connect';

  if (mongoReady && redisReady) {
    return res.status(200).json({
      status: 'ok',
      mongo: 'connected',
      redis: redis ? redis.status : 'memory',
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  }

  return res.status(503).json({
    status: 'error',
    mongo: mongoReady ? 'connected' : 'disconnected',
    redis: redis ? redis.status : 'disconnected',
  });
}

function mountRoutes(app) {
  app.get('/api/health', handleHealthCheck);
  app.use('/api/config', require('../routes/config'));
  app.use('/api/legal', require('../routes/legal'));
  app.use('/api/upload', require('../routes/upload'));
  app.use('/api/auth', require('../routes/auth'));
  app.use('/api/admin', require('../routes/admin'));
  app.use('/api/servers', require('../routes/server'));
  app.use('/api/eggs', require('../routes/eggs'));
  app.use('/api/locations', require('../routes/locations'));
  app.use('/api/panel', panelRoutes);
  app.use('/api/shop', require('../modules/shop/shop.routes'));
  app.use('/api/gifts', require('../modules/gift/gift.routes'));
  app.use('/api/tickets', require('../modules/ticket/ticket.routes'));
  app.use('/api/paypal/webhook', paypalWebhook);
  app.use('/api/paypal', require('../routes/paypal'));
  app.use('/api/razorpay/webhook', require('../routes/razorpayWebhook'));
  app.use('/api/razorpay', require('../routes/razorpay'));
  app.use('/api/plans', require('../modules/plan/plan.routes'));
  app.use('/api/payments', require('../routes/payments'));
  app.use('/api/user/plans', require('../routes/userPlans'));
  app.use('/api/referrals', require('../modules/referrals/referrals.routes'));
  app.use('/api/earn', require('../routes/earn'));
  app.use('/api/oauth', oauthRoutes);
  app.use('/api/activity', require('../routes/activity'));
  app.use('/api/status', require('../routes/status'));
  app.use('/api/coupons', require('../modules/coupon/coupon.routes'));
  app.use('/api/subscriptions', require('../routes/subscriptions'));
  app.use('/api/billing', require('../modules/billing/billing.routes'));
  app.use('/api/currency', require('../modules/currency/currency.routes'));

  app.use('/api', (_req, res) => {
    res.status(404).json({
      error: 'ERR_NOT_FOUND',
      message: 'API route not found',
      details: null,
    });
  });
}

module.exports = { mountRoutes };
