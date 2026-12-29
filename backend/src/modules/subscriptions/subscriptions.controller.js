const subscriptionsService = require('./subscriptions.service');
const AppError = require('../../utils/AppError');
const { isValidEntityId } = require('../../utils/publicId');
const { extractUserId } = require('../../utils/controllerHelpers');
const { createSubscriptionSchema, confirmSubscriptionSchema } = require('./subscriptions.schema');

class SubscriptionsController {
  async list(req, res, next) {
    try {
      const list = await subscriptionsService.listMySubscriptions(extractUserId(req));
      return res.json(list);
    } catch (error) {
      next(error);
    }
  }

  async create(req, res, next) {
    try {
      const parsed = createSubscriptionSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return next(AppError.badRequest('Invalid subscription payload', 'ERR_INVALID_PAYLOAD', parsed.error.flatten()));
      }
      const data = await subscriptionsService.createSubscription(extractUserId(req), parsed.data, req);
      return res.json(data);
    } catch (error) {
      next(error);
    }
  }

  async confirm(req, res, next) {
    try {
      const parsed = confirmSubscriptionSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return next(AppError.badRequest('Invalid confirmation payload', 'ERR_INVALID_PAYLOAD', parsed.error.flatten()));
      }
      const data = await subscriptionsService.confirmSubscription(extractUserId(req), parsed.data, req);
      return res.json(data);
    } catch (error) {
      next(error);
    }
  }

  async pause(req, res, next) {
    try {
      if (!isValidEntityId(req.params.id, 'subscription')) {
        throw AppError.badRequest('Invalid subscription ID format', 'ERR_INVALID_SUBSCRIPTION_ID');
      }
      const data = await subscriptionsService.changeOwnedStatus(extractUserId(req), req.params.id, 'pause', req);
      return res.json({ ok: true, subscription: data });
    } catch (error) {
      next(error);
    }
  }

  async resume(req, res, next) {
    try {
      if (!isValidEntityId(req.params.id, 'subscription')) {
        throw AppError.badRequest('Invalid subscription ID format', 'ERR_INVALID_SUBSCRIPTION_ID');
      }
      const data = await subscriptionsService.changeOwnedStatus(extractUserId(req), req.params.id, 'resume', req);
      return res.json({ ok: true, subscription: data });
    } catch (error) {
      next(error);
    }
  }

  async cancel(req, res, next) {
    try {
      if (!isValidEntityId(req.params.id, 'subscription')) {
        throw AppError.badRequest('Invalid subscription ID format', 'ERR_INVALID_SUBSCRIPTION_ID');
      }
      const data = await subscriptionsService.changeOwnedStatus(extractUserId(req), req.params.id, 'cancel', req);
      return res.json({ ok: true, subscription: data });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new SubscriptionsController();
