const User = require('../../../models/User');
const Server = require('../../../models/Server');
const UserPlan = require('../../../models/UserPlan');
const Ticket = require('../../../models/Ticket');
const AuditLog = require('../../../models/AuditLog');
const Payment = require('../../../models/Payment');
const { activePlanFilter } = require('../../billing/billing.renewal');

const USER_DELETE_ACTIONS = ['admin.user.delete', 'auth.account.delete'];
const SERVER_DELETE_ACTIONS = ['server.delete', 'admin.server.delete', 'admin.user.server.delete'];

const countFacet = (match) => [{ $match: match }, { $count: 'count' }];
const firstCount = (arr) => arr?.[0]?.count || 0;

exports.USER_DELETE_ACTIONS = USER_DELETE_ACTIONS;
exports.SERVER_DELETE_ACTIONS = SERVER_DELETE_ACTIONS;

exports.fetchPrevData = async (prevStartDate, startDate) => {
  const prevRange = { $gte: prevStartDate, $lt: startDate };
  const currRange = { $gte: startDate };
  const activeFilter = activePlanFilter();

  const [
    prevUsers,
    prevServers,
    prevPayments,
    auditFacetRes,
    referralFacetRes,
    planFacetRes,
    ticketFacetRes,
  ] = await Promise.all([
    User.countDocuments({ createdAt: prevRange }),
    Server.countDocuments({ createdAt: prevRange }),
    Payment.aggregate([
      { $match: { createdAt: prevRange, itemType: { $ne: 'credit_topup' } } },
      {
        $group: {
          _id: null,
          revenue: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, { $ifNull: ['$baseAmount', '$amount'] }, 0] } },
          refunds: { $sum: { $cond: [{ $eq: ['$status', 'REFUNDED'] }, { $ifNull: ['$baseAmount', '$amount'] }, 0] } },
          purchases: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
        },
      },
    ]),
    AuditLog.aggregate([
      { $match: { createdAt: prevRange, action: { $in: [...USER_DELETE_ACTIONS, ...SERVER_DELETE_ACTIONS] } } },
      {
        $facet: {
          delUsers: countFacet({ action: { $in: USER_DELETE_ACTIONS } }),
          delServers: countFacet({ action: { $in: SERVER_DELETE_ACTIONS } }),
        },
      },
    ]),
    User.aggregate([
      { $match: { referredBy: { $ne: null }, createdAt: { $gte: prevStartDate } } },
      {
        $facet: {
          prev: countFacet({ createdAt: prevRange }),
          curr: countFacet({ createdAt: currRange }),
        },
      },
    ]),
    UserPlan.aggregate([
      { $match: { ...activeFilter, createdAt: { $gte: prevStartDate } } },
      {
        $facet: {
          prev: countFacet({ createdAt: prevRange }),
          curr: countFacet({ createdAt: currRange }),
        },
      },
    ]),
    Ticket.aggregate([
      { $match: { createdAt: { $gte: prevStartDate } } },
      {
        $facet: {
          prevTotal: countFacet({ createdAt: prevRange }),
          prevOpen: countFacet({ status: 'open', createdAt: prevRange }),
          prevPending: countFacet({ status: 'pending', createdAt: prevRange }),
          prevResolved: countFacet({ status: 'resolved', createdAt: prevRange }),
          currTotal: countFacet({ createdAt: currRange }),
          currOpen: countFacet({ status: 'open', createdAt: currRange }),
          currPending: countFacet({ status: 'pending', createdAt: currRange }),
          currResolved: countFacet({ status: 'resolved', createdAt: currRange }),
        },
      },
    ]),
  ]);

  const auditF = auditFacetRes[0] || {};
  const refF = referralFacetRes[0] || {};
  const planF = planFacetRes[0] || {};
  const tktF = ticketFacetRes[0] || {};

  return {
    prevUsers: prevUsers || 0,
    prevServers: prevServers || 0,
    prevRevenue: prevPayments[0]?.revenue || 0,
    prevRefunds: prevPayments[0]?.refunds || 0,
    prevPurchases: prevPayments[0]?.purchases || 0,
    prevDelUsers: firstCount(auditF.delUsers),
    prevReferrals: firstCount(refF.prev),
    prevActivePlans: firstCount(planF.prev),
    prevDelServers: firstCount(auditF.delServers),
    prevTotalTickets: firstCount(tktF.prevTotal),
    prevOpenTickets: firstCount(tktF.prevOpen),
    prevPendingTickets: firstCount(tktF.prevPending),
    prevResolvedTickets: firstCount(tktF.prevResolved),
    currReferrals: firstCount(refF.curr),
    currActivePlans: firstCount(planF.curr),
    currTotalTickets: firstCount(tktF.currTotal),
    currOpenTickets: firstCount(tktF.currOpen),
    currPendingTickets: firstCount(tktF.currPending),
    currResolvedTickets: firstCount(tktF.currResolved),
  };
};
