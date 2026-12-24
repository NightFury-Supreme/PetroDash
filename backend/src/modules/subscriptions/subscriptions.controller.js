const subscriptionsService = require('./subscriptions.service');
const AppError = require('../../utils/AppError');
const { isValidEntityId } = require('../../utils/publicId');
const { extractUserId } = require('../../utils/controllerHelpers');

class SubscriptionsController {
  async list(req, res, next) {
    try {
      const list = await subscriptionsService.listMySubscriptions(extractUserId(req));
      res.json(list);
    } catch (error) {
      next(error);
    }
  }

  async create(req, res, next) {
    try {
      const { planId, couponCode } = req.body || {};
      if (!planId) throw AppError.badRequest('planId is required', 'ERR_MISSING_PLAN_ID');
      if (!isValidEntityId(planId, 'plan')) throw AppError.badRequest('Invalid plan ID format', 'ERR_INVALID_PLAN_ID');

      const data = await subscriptionsService.createSubscription(extractUserId(req), planId, couponCode);
      res.json(data);
    } catch (error) {
      next(error);
    }
  }

  async confirm(req, res, next) {
    try {
      const { subscriptionId, couponCode } = req.body || {};
      if (!subscriptionId) throw AppError.badRequest('subscriptionId required', 'ERR_MISSING_SUBSCRIPTION_ID');

      await subscriptionsService.confirmSubscription(extractUserId(req), subscriptionId, couponCode);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  }

  async pause(req, res, next) {
    try {
      if (!isValidEntityId(req.params.id, 'subscription')) throw AppError.badRequest('Invalid subscription ID format', 'ERR_INVALID_SUBSCRIPTION_ID');
      await subscriptionsService.pauseSubscription(extractUserId(req), req.params.id);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  }

  async resume(req, res, next) {
    try {
      if (!isValidEntityId(req.params.id, 'subscription')) throw AppError.badRequest('Invalid subscription ID format', 'ERR_INVALID_SUBSCRIPTION_ID');
      await subscriptionsService.resumeSubscription(extractUserId(req), req.params.id);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  }

  async upgrade(req, res, next) {
    try {
      const { newPlanId } = req.body || {};
      if (!newPlanId) throw AppError.badRequest('newPlanId required', 'ERR_MISSING_PLAN_ID');
      if (!isValidEntityId(req.params.id, 'subscription')) throw AppError.badRequest('Invalid subscription ID format', 'ERR_INVALID_SUBSCRIPTION_ID');
      if (!isValidEntityId(newPlanId, 'plan')) throw AppError.badRequest('Invalid plan ID format', 'ERR_INVALID_PLAN_ID');

      await subscriptionsService.upgradeSubscription(extractUserId(req), req.params.id, newPlanId);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  }

  async cancel(req, res, next) {
    try {
      if (!isValidEntityId(req.params.id, 'subscription')) throw AppError.badRequest('Invalid subscription ID format', 'ERR_INVALID_SUBSCRIPTION_ID');
      await subscriptionsService.cancelSubscription(extractUserId(req), req.params.id);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new SubscriptionsController();
