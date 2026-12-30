const Ticket = require('../../models/Ticket');
const Server = require('../../models/Server');
const Payment = require('../../models/Payment');
const User = require('../../models/User');
const { getSettings } = require('../../lib/settings');
const avatarService = require('../../services/avatarService');
const AppError = require('../../utils/AppError');
const { buildIdFilter } = require('../../utils/publicId');
const { ticketIdParamSchema } = require('./ticket.schema');

function parseTicketId(params) {
  const parsed = ticketIdParamSchema.safeParse(params);
  if (!parsed.success) {
    throw AppError.badRequest('Invalid ticket ID format', 'ERR_INVALID_ID', parsed.error.flatten());
  }
  return parsed.data.id;
}

async function verifyTicketAccess(ticketId, userId, isAdmin) {
  const [t, actorDoc] = await Promise.all([
    Ticket.findOne(buildIdFilter(ticketId))
      .select('publicId user deletedByUser')
      .populate('user', 'publicId')
      .lean(),
    resolveUserDoc(userId),
  ]);
  if (!t) throw AppError.notFound('Ticket not found', 'ERR_TICKET_NOT_FOUND');
  const ticketOwnerId = t.user?._id || t.user;
  if (String(ticketOwnerId) !== String(actorDoc._id) && !isAdmin) {
    throw AppError.forbidden('Forbidden', 'ERR_TICKET_FORBIDDEN');
  }
  if (t.deletedByUser && !isAdmin) throw AppError.forbidden('Ticket is deleted', 'ERR_TICKET_DELETED');
  return t;
}

async function resolveUserDoc(userId) {
  const user = await User.findOne(buildIdFilter(userId)).select('_id publicId').lean();
  if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
  return user;
}

async function getActiveTicketsCount(userId) {
  const user = await User.findOne(buildIdFilter(userId)).select('_id').lean();
  if (!user) return 0;
  return Ticket.countDocuments({
    user: user._id,
    status: { $in: ['open', 'pending'] },
    deletedByUser: { $ne: true },
  });
}

async function getTicketCategories() {
  let allowedCategories = [
    'general',
    'billing',
    'technical',
    'abuse',
    'account',
    'server',
    'payment',
    'other',
  ];
  try {
    const s = await getSettings();
    if (s && Array.isArray(s.ticketCategories) && s.ticketCategories.length > 0) {
      allowedCategories = s.ticketCategories.map((c) => String(c)).filter(Boolean);
    }
  } catch (settingsError) {
    process.stderr.write(`[Ticket] getTicketCategories failed: ${settingsError.message}\n`);
    allowedCategories = [
      'general',
      'billing',
      'technical',
      'abuse',
      'account',
      'server',
      'payment',
      'other',
    ];
  }
  return allowedCategories;
}

async function getUserTicketCounts(userId) {
  const user = await User.findOne(buildIdFilter(userId)).select('_id').lean();
  if (!user) return { all: 0, open: 0, pending: 0, resolved: 0, closed: 0 };
  const agg = await Ticket.aggregate([
    { $match: { user: user._id, deletedByUser: { $ne: true } } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const counts = { all: 0, open: 0, pending: 0, resolved: 0, closed: 0 };
  for (const row of agg) {
    if (counts[row._id] !== undefined) {
      counts[row._id] = row.count;
      counts.all += row.count;
    }
  }
  return counts;
}

async function getMentions(userId) {
  const user = await User.findOne(buildIdFilter(userId)).select('_id').lean();
  if (!user) return { servers: [], payments: [] };
  const [servers, payments] = await Promise.all([
    Server.find({ owner: user._id }).select('publicId name identifier').limit(5).lean(),
    Payment.find({ userId: user._id, status: 'COMPLETED' })
      .select('publicId amount createdAt')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);
  return {
    servers: servers.map((s) => ({ id: s.publicId, name: s.name, identifier: s.identifier })),
    payments: payments.map((p) => ({ id: p.publicId, amount: p.amount, createdAt: p.createdAt })),
  };
}

function formatTicketMessage(m, publicTicketId, isAdmin) {
  const publicMsgId = m.publicId;
  let author = m.author;
  if (author && typeof author === 'object') {
    const authorPublicId = author.publicId;
    const profilePicture = avatarService.resolveAvatar(author);
    const { _id: _aid, publicId: _apid, ...rawAuthor } = author;
    if (!isAdmin && (m.authorRole === 'admin' || m.authorRole === 'staff')) {
      const { email: _email, ...safeAuthor } = rawAuthor;
      author = { ...safeAuthor, id: authorPublicId, profilePicture };
    } else {
      author = { ...rawAuthor, id: authorPublicId, profilePicture };
    }
  }
  const { _id: _dbId, __v: _version, publicId: _pid, ...msgData } = m;
  return {
    ...msgData,
    id: publicMsgId,
    ticket: publicTicketId,
    author,
  };
}

async function findTicketIdsSortedByPriority(query, direction, skip, limit) {
  const rows = await Ticket.aggregate([
    { $match: query },
    {
      $addFields: {
        _priorityRank: {
          $switch: {
            branches: [
              { case: { $eq: ['$priority', 'high'] }, then: 3 },
              { case: { $eq: ['$priority', 'medium'] }, then: 2 },
              { case: { $eq: ['$priority', 'low'] }, then: 1 },
            ],
            default: 0,
          },
        },
      },
    },
    { $sort: { _priorityRank: direction, updatedAt: -1 } },
    { $skip: skip },
    { $limit: limit },
    { $project: { _id: 1 } },
  ]);
  return rows.map((row) => row._id);
}

function orderDocsByIds(docs, orderedIds) {
  const map = new Map(docs.map((doc) => [String(doc._id), doc]));
  return orderedIds.map((id) => map.get(String(id))).filter(Boolean);
}

module.exports = {
  resolveUserDoc,
  getActiveTicketsCount,
  getTicketCategories,
  getUserTicketCounts,
  getMentions,
  formatTicketMessage,
  parseTicketId,
  verifyTicketAccess,
  findTicketIdsSortedByPriority,
  orderDocsByIds,
};
