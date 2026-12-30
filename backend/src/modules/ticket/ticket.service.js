const Ticket = require('../../models/Ticket');
const TicketMessage = require('../../models/TicketMessage');
const { buildIdFilter, isValidPublicId, formatPublicEntity } = require('../../utils/publicId');
const { toSafeString, escapeRegex } = require('../../utils/safeFields');
const {
  resolveUserDoc,
  getActiveTicketsCount,
  getTicketCategories,
  getUserTicketCounts,
  getMentions,
  formatTicketMessage,
  findTicketIdsSortedByPriority,
  orderDocsByIds,
} = require('./ticket.helpers');
const {
  createTicket,
  sendTicketMessage,
  updateTicketStatus,
} = require('./ticket.mutations.service');
const AppError = require('../../utils/AppError');

const VALID_TICKET_STATUSES = ['open', 'pending', 'resolved', 'closed'];

class TicketService {
  getActiveTicketsCount(userId) {
    return getActiveTicketsCount(userId);
  }

  getTicketCategories() {
    return getTicketCategories();
  }

  createTicket(userId, payload) {
    return createTicket(userId, payload);
  }

  getUserTicketCounts(userId) {
    return getUserTicketCounts(userId);
  }

  async getUserTickets(userId, { page, limit, status, category, search, sortBy }) {
    const userDoc = await resolveUserDoc(userId);
    const query = { user: userDoc._id, deletedByUser: { $ne: true } };

    const safeStatus = VALID_TICKET_STATUSES.find((s) => s === toSafeString(status).trim());
    if (safeStatus) query.status = { $eq: safeStatus };

    const safeCategory = toSafeString(category).trim();
    if (safeCategory) query.category = { $eq: safeCategory };

    const trimmed = toSafeString(search).trim();
    if (trimmed) {
      const escaped = escapeRegex(trimmed);
      const searchRegex = { $regex: escaped, $options: 'i' };
      const orConditions = [{ title: searchRegex }];

      const cleanId = trimmed.replace(/^ticket\s*#?\s*/i, '').replace(/^#\s*/, '').trim();
      if (isValidPublicId(cleanId, 'ticket')) {
        orConditions.push({ publicId: { $eq: cleanId } });
      } else if (/^tkt_[0-9a-f]{1,20}$/i.test(cleanId)) {
        orConditions.push({ publicId: { $regex: escapeRegex(cleanId), $options: 'i' } });
      }

      if (cleanId && cleanId !== trimmed) {
        orConditions.push({ title: { $regex: escapeRegex(cleanId), $options: 'i' } });
      }

      query.$or = orConditions;
    }

    const isPrioritySort = sortBy === 'priority_desc' || sortBy === 'priority_asc';
    const skip = (page - 1) * limit;
    let total;
    let tickets;

    if (isPrioritySort) {
      const direction = sortBy === 'priority_desc' ? -1 : 1;
      const [count, orderedIds] = await Promise.all([
        Ticket.countDocuments(query),
        findTicketIdsSortedByPriority(query, direction, skip, limit),
      ]);
      total = count;
      const docs = orderedIds.length
        ? await Ticket.find({ _id: { $in: orderedIds } })
            .select(
              'publicId user assignee title category priority status tags deletedByUser lastUserActivityAt lastAdminReplyAt closedAt createdAt updatedAt'
            )
            .populate('user', 'publicId username email profilePicture')
            .lean()
        : [];
      tickets = orderDocsByIds(docs, orderedIds);
    } else {
      let sort = { updatedAt: -1 };
      switch (sortBy) {
        case 'updated_asc':
          sort = { updatedAt: 1 };
          break;
        case 'created_desc':
          sort = { createdAt: -1 };
          break;
        case 'created_asc':
          sort = { createdAt: 1 };
          break;
      }

      [total, tickets] = await Promise.all([
        Ticket.countDocuments(query),
        Ticket.find(query)
          .select(
            'publicId user assignee title category priority status tags deletedByUser lastUserActivityAt lastAdminReplyAt closedAt createdAt updatedAt'
          )
          .populate('user', 'publicId username email profilePicture')
          .sort(sort)
          .skip(skip)
          .limit(limit)
          .lean(),
      ]);
    }

    const mappedTickets = tickets.map((t) => {
      const clean = formatPublicEntity(t, 'ticket');
      if (clean.user && typeof clean.user === 'object') {
        clean.user = formatPublicEntity(clean.user, 'user');
      } else {
        clean.user = null;
      }
      return clean;
    });

    return { tickets: mappedTickets, total };
  }

  async getTicketDetail(ticketId, userId, isAdmin = false) {
    const [t, actorDoc] = await Promise.all([
      Ticket.findOne(buildIdFilter(ticketId))
        .select(
          'publicId user assignee title category priority status tags deletedByUser lastUserActivityAt lastAdminReplyAt closedAt createdAt updatedAt'
        )
        .populate('user', 'publicId username email profilePicture')
        .lean(),
      resolveUserDoc(userId),
    ]);
    if (!t) throw AppError.notFound('Ticket not found', 'ERR_TICKET_NOT_FOUND');
    const ticketOwnerId = t.user?._id || t.user;
    if (String(ticketOwnerId) !== String(actorDoc._id) && !isAdmin) {
      throw AppError.forbidden('Forbidden', 'ERR_TICKET_FORBIDDEN');
    }
    if (t.deletedByUser && !isAdmin) {
      throw AppError.forbidden('This ticket has been deleted', 'ERR_TICKET_DELETED');
    }

    const formatted = formatPublicEntity(t, 'ticket');
    if (formatted.user && typeof formatted.user === 'object') {
      formatted.user = formatPublicEntity(formatted.user, 'user');
    }
    formatted.messages = [];
    return formatted;
  }

  async getTicketMessages(ticketId, userId, isAdmin = false, queryParam = {}) {
    const [t, userDoc] = await Promise.all([
      Ticket.findOne(buildIdFilter(ticketId)).select('_id publicId user deletedByUser').lean(),
      resolveUserDoc(userId),
    ]);
    if (!t) throw AppError.notFound('Ticket not found', 'ERR_TICKET_NOT_FOUND');
    if (String(t.user) !== String(userDoc._id) && !isAdmin) {
      throw AppError.forbidden('Forbidden', 'ERR_TICKET_FORBIDDEN');
    }
    if (t.deletedByUser && !isAdmin) {
      throw AppError.forbidden('Ticket is deleted', 'ERR_TICKET_DELETED');
    }

    const msgQuery = { ticket: t._id };
    if (!isAdmin) {
      msgQuery.internal = { $ne: true };
    }

    const hasPagination =
      queryParam &&
      (queryParam.limit !== undefined ||
        queryParam.before !== undefined ||
        queryParam.since !== undefined);
    const publicTicketId = t.publicId;

    if (!hasPagination) {
      const messages = await TicketMessage.find(msgQuery)
        .select('publicId ticket author authorRole body internal createdAt')
        .populate('author', 'publicId username email profilePicture')
        .sort({ createdAt: 1 })
        .lean();
      return messages.map((m) => formatTicketMessage(m, publicTicketId, isAdmin));
    }

    const limit = Math.min(100, Math.max(1, parseInt(String(queryParam.limit || '50'), 10) || 50));
    if (typeof queryParam.before === 'string' && isValidPublicId(queryParam.before, 'message')) {
      const bMsg = await TicketMessage.findOne({ ...buildIdFilter(queryParam.before.trim()), ticket: t._id })
        .select('_id')
        .lean();
      if (bMsg) msgQuery._id = { $lt: bMsg._id };
    }
    if (typeof queryParam.since === 'string' && isValidPublicId(queryParam.since, 'message')) {
      const sMsg = await TicketMessage.findOne({ ...buildIdFilter(queryParam.since.trim()), ticket: t._id })
        .select('_id')
        .lean();
      if (sMsg) msgQuery._id = { ...msgQuery._id, $gt: sMsg._id };
    }

    const messages = await TicketMessage.find(msgQuery)
      .select('publicId ticket author authorRole body internal createdAt')
      .populate('author', 'publicId username email profilePicture')
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();

    const hasMore = messages.length > limit;
    if (hasMore) messages.pop();

    return {
      messages: messages.reverse().map((m) => formatTicketMessage(m, publicTicketId, isAdmin)),
      hasMore,
    };
  }

  getMentions(userId) {
    return getMentions(userId);
  }

  sendTicketMessage(ticketId, userId, body, isAdmin = false, actorRole = null) {
    return sendTicketMessage(ticketId, userId, body, isAdmin, actorRole);
  }

  updateTicketStatus(ticketId, userId, action, isAdmin = false) {
    return updateTicketStatus(ticketId, userId, action, isAdmin);
  }
}

module.exports = new TicketService();
