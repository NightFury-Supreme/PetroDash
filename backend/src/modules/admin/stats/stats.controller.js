const statsService = require('./stats.service');
const { statsQuerySchema } = require('./stats.schema');
const { setPrivateNoCache } = require('../../../utils/controllerHelpers');
const { isAdminRole } = require('../../../lib/roles');
const AppError = require('../../../utils/AppError');

function redactRevenueForStaff(stats) {
  return {
    ...stats,
    metrics: {
      ...stats.metrics,
      totalRevenue: 0,
      revenueTrend: '0%',
      allTimeRevenue: 0,
      topUpRevenue: 0,
      topUpPurchases: 0,
      revenueByCurrency: {},
      avgOrder: 0,
      avgOrderTrend: '0%',
      refunds: 0,
      refundsTrend: '0%',
    },
    overviewData: Array.isArray(stats.overviewData)
      ? stats.overviewData.map(({ revenue: _r, ...rest }) => rest)
      : [],
    financialData: [],
    planRevenueData: [],
  };
}

exports.getStats = async (req, res, next) => {
    try {
        const parsed = statsQuerySchema.safeParse(req.query);
        if (!parsed.success) {
            throw new AppError('Invalid query parameters', 400, 'ERR_INVALID_QUERY_PARAMS', parsed.error.flatten());
        }
        const { range, refresh } = parsed.data;
        const result = await statsService.getStats(range, refresh === 'true');
        setPrivateNoCache(res);
        res.json(isAdminRole(req.user?.role) ? result : redactRevenueForStaff(result));
    } catch (error) {
        if (error instanceof AppError) {
            return next(error);
        }
        next(AppError.internal('Failed to fetch dashboard stats', 'ERR_STATS_FETCH_FAILED'));
    }
};
