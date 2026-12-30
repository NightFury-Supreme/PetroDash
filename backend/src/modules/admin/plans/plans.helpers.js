const UserPlan = require('../../../models/UserPlan');
const AppError = require('../../../utils/AppError');

function buildActiveUserPlanExpr(now = new Date()) {
  return {
    $and: [
      { $eq: ['$status', 'active'] },
      {
        $or: [
          { $eq: ['$isLifetime', true] },
          { $eq: [{ $ifNull: ['$expiresAt', null] }, null] },
          { $gt: ['$expiresAt', now] },
        ],
      },
    ],
  };
}

async function getPlanUsageStatsMap(planIds) {
  if (!Array.isArray(planIds) || planIds.length === 0) return {};
  const now = new Date();
  const stats = await UserPlan.aggregate([
    { $match: { planId: { $in: planIds } } },
    {
      $group: {
        _id: '$planId',
        totalPurchases: { $sum: 1 },
        currentUsers: { $sum: { $cond: [buildActiveUserPlanExpr(now), 1, 0] } },
      },
    },
  ]);
  return stats.reduce((acc, curr) => {
    acc[curr._id.toString()] = curr;
    return acc;
  }, {});
}

function parseAndValidatePlanDates(target, existingPlan = null) {
  if (target.availableAt !== undefined) {
    if (target.availableAt === null || target.availableAt === '') {
      target.availableAt = null;
    } else {
      const parsed = new Date(target.availableAt);
      if (Number.isNaN(parsed.getTime())) {
        throw AppError.badRequest('Invalid availableAt date', 'ERR_INVALID_DATE_RANGE');
      }
      target.availableAt = parsed;
    }
  }
  if (target.availableUntil !== undefined) {
    if (target.availableUntil === null || target.availableUntil === '') {
      target.availableUntil = null;
    } else {
      const parsed = new Date(target.availableUntil);
      if (Number.isNaN(parsed.getTime())) {
        throw AppError.badRequest('Invalid availableUntil date', 'ERR_INVALID_DATE_RANGE');
      }
      target.availableUntil = parsed;
    }
  }
  const effectiveStart = target.availableAt !== undefined ? target.availableAt : (existingPlan?.availableAt || null);
  const effectiveEnd = target.availableUntil !== undefined ? target.availableUntil : (existingPlan?.availableUntil || null);
  if (effectiveStart && effectiveEnd && new Date(effectiveStart).getTime() > new Date(effectiveEnd).getTime()) {
    throw AppError.badRequest('availableAt must be earlier than or equal to availableUntil', 'ERR_INVALID_DATE_RANGE');
  }
}

module.exports = {
  buildActiveUserPlanExpr,
  getPlanUsageStatsMap,
  parseAndValidatePlanDates,
};
