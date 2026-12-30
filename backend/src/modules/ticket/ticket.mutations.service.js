const Ticket = require('../../models/Ticket');
const TicketMessage = require('../../models/TicketMessage');
const UserPlan = require('../../models/UserPlan');
const { acquireLock, releaseLock } = require('../../lib/redis');
const { sanitizeTicketMentions } = require('../../utils/ticketMentions');
const { buildIdFilter } = require('../../utils/publicId');
const { isAdminRole } = require('../../lib/roles');
const AppError = require('../../utils/AppError');
const {
  resolveUserDoc,
  getActiveTicketsCount,
  getTicketCategories,
  formatTicketMessage,
} = require('./ticket.helpers');

async function loadAuthorizedTicketForMutation(ticketId, userId, isAdmin) {
  const [t, actorDoc] = await Promise.all([
    Ticket.findOne(buildIdFilter(ticketId)).populate('user', 'publicId'),
    resolveUserDoc(userId),
  ]);
  if (!t) throw AppError.notFound('Ticket not found', 'ERR_TICKET_NOT_FOUND');
  const ticketOwnerId = t.user?._id || t.user;
  const ownerPublicId = t.user?.publicId || String(userId);
  if (String(ticketOwnerId) !== String(actorDoc._id) && !isAdmin) {
    throw AppError.forbidden('Forbidden', 'ERR_TICKET_FORBIDDEN');
  }
  if (t.deletedByUser && !isAdmin) {
    throw AppError.forbidden('Ticket is deleted', 'ERR_TICKET_DELETED');
  }
  return { t, actorDoc, ownerPublicId };
}

async function createTicket(userId, { title, message, category, priority }) {
  const lockKey = `ticket:create:${userId}`;
  const lockToken = await acquireLock(lockKey, 5000);
  if (!lockToken) {
    throw AppError.tooManyRequests('Ticket creation in progress, please wait', 'ERR_TICKET_RATE_LIMIT');
  }

  try {
    const user = await resolveUserDoc(userId);
    const userDocId = user._id;
    const activeCount = await getActiveTicketsCount(userId);
    if (activeCount >= 3) {
      throw AppError.tooManyRequests(
        'You have reached the maximum limit of active tickets. Please wait for existing tickets to be resolved.',
        'ERR_TICKET_LIMIT_REACHED'
      );
    }

    const categories = await getTicketCategories();
    const finalCategory =
      categories.find((c) => c.toLowerCase() === (category || '').toLowerCase()) ||
      categories[0] ||
      'general';

    let effectivePriority = 'low';
    if (priority && ['low', 'medium', 'high'].includes(priority)) {
      effectivePriority = priority;
    } else {
      try {
        const activePlans = await UserPlan.find({ userId: userDocId, status: 'active' })
          .select('_id')
          .limit(1)
          .lean();
        if (activePlans && activePlans.length > 0) effectivePriority = 'high';
      } catch (planQueryErr) {
        process.stderr.write(`[Ticket] priority plan lookup failed: ${planQueryErr.message}\n`);
        effectivePriority = 'low';
      }
    }

    const now = new Date();
    const ticket = await Ticket.create({
      user: userDocId,
      title: title.trim(),
      category: finalCategory,
      priority: effectivePriority,
      lastUserActivityAt: now,
    });

    const sanitizedBody = await sanitizeTicketMentions(message.trim(), userId);
    await TicketMessage.create({
      ticket: ticket._id,
      author: userDocId,
      authorRole: 'user',
      body: sanitizedBody,
      createdAt: now,
    });

    return ticket;
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

async function sendTicketMessage(ticketId, userId, body, isAdmin = false, actorRole = null) {
  const lockKey = `ticket:mutation:${ticketId}`;
  const lockToken = await acquireLock(lockKey, 5000);
  if (!lockToken) {
    throw AppError.tooManyRequests('Message send in progress, please wait', 'ERR_TICKET_RATE_LIMIT');
  }

  try {
    const { t, actorDoc, ownerPublicId } = await loadAuthorizedTicketForMutation(ticketId, userId, isAdmin);
    if (t.status === 'closed') {
      throw AppError.badRequest('Ticket is closed. Please reopen it first.', 'ERR_TICKET_CLOSED');
    }

    if (!isAdmin) {
      const lastUserMessage = await TicketMessage.findOne({ ticket: t._id, author: actorDoc._id })
        .select('createdAt')
        .sort({ _id: -1 })
        .lean();
      if (lastUserMessage && Date.now() - new Date(lastUserMessage.createdAt).getTime() < 10000) {
        throw AppError.tooManyRequests(
          'Please wait a few seconds before sending another message.',
          'ERR_TICKET_RATE_LIMIT'
        );
      }
    }

    const now = new Date();
    const sanitizedBody = await sanitizeTicketMentions(body.trim(), ownerPublicId);
    const savedMsg = await TicketMessage.create({
      ticket: t._id,
      author: actorDoc._id,
      authorRole: isAdmin ? (isAdminRole(actorRole) || !actorRole ? 'admin' : 'staff') : 'user',
      body: sanitizedBody,
      createdAt: now,
    });

    t.updatedAt = now;
    if (isAdmin) {
      if (!t.firstAdminReplyAt) t.firstAdminReplyAt = now;
      t.lastAdminReplyAt = now;
    } else t.lastUserActivityAt = now;
    if (t.status === 'resolved' || t.status === 'pending') t.status = 'open';
    await t.save();

    await savedMsg.populate('author', 'publicId username email profilePicture');
    return { message: formatTicketMessage(savedMsg.toObject(), t.publicId, isAdmin), status: t.status, ticket: t, ownerPublicId };
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

async function updateTicketStatus(ticketId, userId, action, isAdmin = false) {
  const lockKey = `ticket:mutation:${ticketId}`;
  const lockToken = await acquireLock(lockKey, 5000);
  if (!lockToken) {
    throw AppError.tooManyRequests('Status update in progress, please wait', 'ERR_TICKET_RATE_LIMIT');
  }

  try {
    const { t, ownerPublicId } = await loadAuthorizedTicketForMutation(ticketId, userId, isAdmin);
    const oldStatus = t.status;

    if (action === 'resolved' || action === 'resolve') {
      if (t.status === 'closed') {
        throw AppError.badRequest('Cannot modify a closed ticket.', 'ERR_TICKET_CLOSED');
      }
      t.status = 'resolved';
    } else if (action === 'reopen') {
      if (t.status === 'closed' && !isAdmin) {
        throw AppError.forbidden('Only staff can reopen a closed ticket.', 'ERR_TICKET_CLOSED');
      }
      const activeCount = await getActiveTicketsCount(ownerPublicId);
      if (activeCount >= 3) {
        throw AppError.tooManyRequests(
          'You have reached the maximum limit of 3 active tickets. Cannot reopen.',
          'ERR_TICKET_LIMIT_REACHED'
        );
      }
      t.status = 'open';
      t.closedAt = null;
    } else {
      throw AppError.badRequest('Invalid action', 'ERR_INVALID_ACTION');
    }

    t.updatedAt = new Date();
    await t.save();
    return { ticket: t, oldStatus, ownerPublicId };
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

module.exports = {
  createTicket,
  sendTicketMessage,
  updateTicketStatus,
};
