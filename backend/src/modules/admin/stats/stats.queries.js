const User = require('../../../models/User');
const Server = require('../../../models/Server');
const Egg = require('../../../models/Egg');
const Location = require('../../../models/Location');
const UserPlan = require('../../../models/UserPlan');
const Ticket = require('../../../models/Ticket');
const AuditLog = require('../../../models/AuditLog');
const Payment = require('../../../models/Payment');
const { activePlanFilter } = require('../../billing/billing.renewal');
const { USER_DELETE_ACTIONS, SERVER_DELETE_ACTIONS, fetchPrevData } = require('./stats.prevQueries');

exports.fetchPrevData = fetchPrevData;

exports.fetchAggregateData = async (startDate) => {
  const [
    totalUsers,
    totalServers,
    eggsCount,
    locationsCount,
    newLocations,
    newEggs,
    activePlans,
    referralsTotal,
    userChartFacet,
    serverDistRes,
    serverPeriodFacet,
    auditPeriodFacet,
    ticketFacetRes,
    paymentFacetRes,
    planPurchasesAgg,
  ] = await Promise.all([
    User.countDocuments({}),
    Server.countDocuments({ status: 'active' }),
    Egg.countDocuments({}),
    Location.countDocuments({}),
    Location.countDocuments({ createdAt: { $gte: startDate } }),
    Egg.countDocuments({ createdAt: { $gte: startDate } }),
    UserPlan.countDocuments(activePlanFilter()),
    User.countDocuments({ referredBy: { $ne: null } }),
    User.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $facet: {
          userChart: [{ $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } }],
          referralChart: [
            { $match: { referredBy: { $ne: null } } },
            { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
          ],
        },
      },
    ]),
    Server.aggregate([
      { $match: { status: 'active' } },
      {
        $facet: {
          byEgg: [
            { $group: { _id: '$eggId', count: { $sum: 1 } } },
            { $lookup: { from: 'eggs', localField: '_id', foreignField: '_id', as: 'egg' } },
            { $unwind: { path: '$egg', preserveNullAndEmptyArrays: true } },
            { $project: { _id: 0, eggId: '$egg.publicId', name: '$egg.name', count: 1 } },
          ],
          byLocation: [
            { $group: { _id: '$locationId', count: { $sum: 1 } } },
            { $lookup: { from: 'locations', localField: '_id', foreignField: '_id', as: 'location' } },
            { $unwind: { path: '$location', preserveNullAndEmptyArrays: true } },
            { $project: { _id: 0, locationId: '$location.publicId', name: '$location.name', count: 1 } },
          ],
        },
      },
    ]),
    Server.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $facet: {
          serverChart: [{ $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } }],
          eggGrowth: [
            { $lookup: { from: 'eggs', localField: 'eggId', foreignField: '_id', as: 'egg' } },
            { $unwind: { path: '$egg', preserveNullAndEmptyArrays: true } },
            {
              $group: {
                _id: { date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, eggName: '$egg.name' },
                count: { $sum: 1 },
              },
            },
          ],
        },
      },
    ]),
    AuditLog.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate },
          action: { $in: [...SERVER_DELETE_ACTIONS, ...USER_DELETE_ACTIONS, 'ticket.status_change', 'admin.ticket.update'] },
        },
      },
      {
        $facet: {
          serverDel: [
            { $match: { action: { $in: SERVER_DELETE_ACTIONS } } },
            { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
          ],
          accountDel: [
            { $match: { action: { $in: USER_DELETE_ACTIONS } } },
            { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
          ],
          ticketReopened: [
            {
              $match: {
                action: { $in: ['ticket.status_change', 'admin.ticket.update'] },
                'meta.changes.status.old': { $in: ['resolved', 'closed'] },
                'meta.changes.status.new': 'open',
              },
            },
            { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
          ],
        },
      },
    ]),
    Ticket.aggregate([
      {
        $facet: {
          counts: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          created: [
            { $match: { createdAt: { $gte: startDate } } },
            { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
          ],
          resolved: [
            { $match: { status: 'resolved', updatedAt: { $gte: startDate } } },
            { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$updatedAt' } }, count: { $sum: 1 } } },
          ],
          closed: [
            { $match: { status: 'closed', closedAt: { $gte: startDate } } },
            { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$closedAt' } }, count: { $sum: 1 } } },
          ],
          avgRes: [
            { $match: { status: { $in: ['resolved', 'closed'] } } },
            { $project: { duration: { $subtract: ['$updatedAt', '$createdAt'] } } },
            { $group: { _id: null, avgRes: { $avg: '$duration' } } },
          ],
          avgResp: [
            { $match: { firstAdminReplyAt: { $type: 'date' } } },
            { $project: { duration: { $subtract: ['$firstAdminReplyAt', '$createdAt'] } } },
            { $group: { _id: null, avgResp: { $avg: '$duration' } } },
          ],
          dailyRes: [
            { $match: { status: { $in: ['resolved', 'closed'] }, updatedAt: { $gte: startDate } } },
            { $project: { day: { $dateToString: { format: '%Y-%m-%d', date: '$updatedAt' } }, duration: { $subtract: ['$updatedAt', '$createdAt'] } } },
            { $group: { _id: '$day', avgRes: { $avg: '$duration' } } },
          ],
          dailyResp: [
            { $match: { firstAdminReplyAt: { $gte: startDate } } },
            { $project: { day: { $dateToString: { format: '%Y-%m-%d', date: '$firstAdminReplyAt' } }, duration: { $subtract: ['$firstAdminReplyAt', '$createdAt'] } } },
            { $group: { _id: '$day', avgResp: { $avg: '$duration' } } },
          ],
        },
      },
    ]),
    Payment.aggregate([
      {
        $facet: {
          revenueMetrics: [
            { $match: { createdAt: { $gte: startDate }, itemType: { $ne: 'credit_topup' } } },
            {
              $group: {
                _id: { date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } } },
                revenue: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, { $ifNull: ['$baseAmount', '$amount'] }, 0] } },
                refunds: { $sum: { $cond: [{ $eq: ['$status', 'REFUNDED'] }, { $ifNull: ['$baseAmount', '$amount'] }, 0] } },
                purchases: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
              },
            },
          ],
          periodPlanRevenue: [
            { $match: { status: 'COMPLETED', itemType: { $ne: 'credit_topup' }, createdAt: { $gte: startDate } } },
            { $lookup: { from: 'plans', localField: 'planId', foreignField: '_id', as: 'plan' } },
            { $unwind: { path: '$plan', preserveNullAndEmptyArrays: true } },
            {
              $group: {
                _id: { planName: '$plan.name', currency: { $ifNull: ['$currency', 'USD'] } },
                purchases: { $sum: 1 },
                revenue: { $sum: '$amount' },
                baseRevenue: { $sum: { $ifNull: ['$baseAmount', '$amount'] } },
              },
            },
          ],
          allTimePayments: [
            { $match: { status: 'COMPLETED', itemType: { $ne: 'credit_topup' } } },
            { $group: { _id: null, total: { $sum: { $ifNull: ['$baseAmount', '$amount'] } }, count: { $sum: 1 } } },
          ],
          topUpMetrics: [
            { $match: { status: 'COMPLETED', itemType: 'credit_topup', createdAt: { $gte: startDate } } },
            { $group: { _id: null, revenue: { $sum: { $ifNull: ['$baseAmount', '$amount'] } }, count: { $sum: 1 } } },
          ],
        },
      },
    ]),
    UserPlan.aggregate([
      { $match: { status: { $in: ['active', 'expired'] }, createdAt: { $gte: startDate } } },
      { $lookup: { from: 'plans', localField: 'planId', foreignField: '_id', as: 'plan' } },
      { $unwind: { path: '$plan', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: { date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, planName: '$plan.name' },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const uF = userChartFacet[0] || {};
  const sdF = serverDistRes[0] || {};
  const spF = serverPeriodFacet[0] || {};
  const aF = auditPeriodFacet[0] || {};
  const tF = ticketFacetRes[0] || {};
  const pF = paymentFacetRes[0] || {};

  return [
    totalUsers, totalServers, eggsCount, locationsCount,
    tF.counts || [], sdF.byEgg || [], sdF.byLocation || [],
    uF.userChart || [], spF.serverChart || [],
    aF.serverDel || [], aF.accountDel || [],
    tF.created || [], tF.resolved || [], tF.closed || [], aF.ticketReopened || [], uF.referralChart || [],
    pF.revenueMetrics || [], planPurchasesAgg, spF.eggGrowth || [], pF.periodPlanRevenue || [], pF.allTimePayments || [],
    activePlans, referralsTotal, tF.avgRes || [], tF.avgResp || [], tF.dailyRes || [], tF.dailyResp || [],
    newLocations, newEggs, pF.topUpMetrics || [],
  ];
};
