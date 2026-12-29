const AppError = require('../../utils/AppError');
const { isValidEntityId } = require('../../utils/publicId');
const { adminListSubscriptionsSchema } = require('./subscriptions.schema');
const { listAdminSubscriptions, adminChangeSubscriptionStatus } = require('./subscriptions.admin.service');

async function listHandler(req, res, next) {
  try {
    const parsed = adminListSubscriptionsSchema.safeParse(req.query || {});
    if (!parsed.success) {
      return next(AppError.badRequest('Invalid query params', 'ERR_INVALID_QUERY_PARAMS', parsed.error.flatten()));
    }
    const result = await listAdminSubscriptions(parsed.data);
    return res.json(result);
  } catch (error) {
    next(error);
  }
}

function makeAction(action) {
  return async (req, res, next) => {
    try {
      if (!isValidEntityId(req.params.id, 'subscription')) {
        throw AppError.badRequest('Invalid subscription ID format', 'ERR_INVALID_SUBSCRIPTION_ID');
      }
      const subscription = await adminChangeSubscriptionStatus(req.params.id, action, req);
      return res.json({ ok: true, subscription });
    } catch (error) {
      next(error);
    }
  };
}

module.exports = {
  listHandler,
  pauseHandler: makeAction('pause'),
  resumeHandler: makeAction('resume'),
  cancelHandler: makeAction('cancel'),
};
