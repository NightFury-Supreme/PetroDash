const activityService = require('./activity.service');
const { activityQuerySchema } = require('./activity.schema');
const { extractUserId, setPrivateNoCache } = require('../../utils/controllerHelpers');
const AppError = require('../../utils/AppError');

class ActivityController {
  async getUserActivity(req, res, next) {
    try {
      const parsed = activityQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        throw AppError.badRequest(
          'ERR_ACTIVITY_QUERY_INVALID',
          'ERR_ACTIVITY_QUERY_INVALID',
          parsed.error.flatten()
        );
      }

      setPrivateNoCache(res);

      const { page, limit } = parsed.data;
      const userIdentifier = extractUserId(req);
      const result = await activityService.getUserActivityLogs(userIdentifier, page, limit);
      return res.json({ success: true, ...result });
    } catch (error) {
      next(
        error instanceof AppError
          ? error
          : AppError.internal('ERR_ACTIVITY_FETCH_FAILED', 'ERR_ACTIVITY_FETCH_FAILED')
      );
    }
  }
}

module.exports = new ActivityController();

