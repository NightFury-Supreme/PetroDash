const ticketService = require('./ticket.service');
const {
  createTicketSchema,
  sendTicketMessageSchema,
  updateTicketStatusSchema,
  getMineQuerySchema,
  getMessagesQuerySchema,
} = require('./ticket.schema');
const { getOrSetCache, deleteCache, publishEvent } = require('../../lib/redis');
const { logUserActivity } = require('../../middleware/userActivity');
const { writeAudit } = require('../../middleware/audit');
const { formatPublicEntity } = require('../../utils/publicId');
const { extractUserId, setPrivateNoCache } = require('../../utils/controllerHelpers');
const { isStaffOrAdmin } = require('../../lib/roles');
const { parseTicketId, verifyTicketAccess } = require('./ticket.helpers');
const { invalidateTicketCaches, sendTicketCreatedEmail, sendTicketReopenedEmail, publishTicketUpdate } = require('./ticket.events');
const AppError = require('../../utils/AppError');

class TicketController {
  async getCategories(req, res, next) {
    try {
      setPrivateNoCache(res);
      const categories = await getOrSetCache(
        'tickets:categories',
        () => ticketService.getTicketCategories(),
        300
      );
      res.json({ categories });
    } catch (error) {
      next(error);
    }
  }

  async createTicket(req, res, next) {
    try {
      setPrivateNoCache(res);
      const userId = extractUserId(req);
      if (!userId) return next(AppError.unauthorized('Authentication required', 'ERR_UNAUTHORIZED'));

      const parsed = createTicketSchema.safeParse(req.body);
      if (!parsed.success) {
        throw AppError.badRequest('Validation failed', 'ERR_INVALID_PAYLOAD', parsed.error.flatten());
      }
      const ticket = await ticketService.createTicket(userId, parsed.data);
      sendTicketCreatedEmail(userId, ticket);

      await invalidateTicketCaches(null, userId);
      await deleteCache('tickets:admin:categories:usage');
      const publicTicketId = ticket.publicId;
      const createdPayload = {
        created: { subject: ticket.title, category: ticket.category, priority: ticket.priority },
      };
      await writeAudit(req, 'ticket.create', 'ticket', publicTicketId, {
        ticketId: publicTicketId,
        targetUserId: String(userId),
        audience: 'both',
        ...createdPayload,
      });
      await logUserActivity(req, 'ticket.create', { ticketId: publicTicketId, ...createdPayload });
      const responseData = formatPublicEntity(ticket, 'ticket');
      res.status(201).json(responseData);
    } catch (error) {
      next(error);
    }
  }

  async getCounts(req, res, next) {
    try {
      setPrivateNoCache(res);
      const userId = extractUserId(req);
      if (!userId) return next(AppError.unauthorized('Authentication required', 'ERR_UNAUTHORIZED'));

      const cacheKey = `tickets:user:counts:${userId}`;
      const counts = await getOrSetCache(cacheKey, () => ticketService.getUserTicketCounts(userId), 30);
      res.json(counts);
    } catch (error) {
      next(error);
    }
  }

  async getMine(req, res, next) {
    try {
      setPrivateNoCache(res);
      const userId = extractUserId(req);
      if (!userId) return next(AppError.unauthorized('Authentication required', 'ERR_UNAUTHORIZED'));

      const queryParsed = getMineQuerySchema.safeParse(req.query);
      if (!queryParsed.success) {
        throw AppError.badRequest(
          'Invalid query parameters',
          'ERR_TICKET_QUERY_INVALID',
          queryParsed.error.flatten()
        );
      }
      const { page, limit, status, category, search, sortBy } = queryParsed.data;

      const cacheKey = `tickets:mine:${userId}:${page}:${limit}:${status || ''}:${category || ''}:${search || ''}:${sortBy || ''}`;
      const payload = await getOrSetCache(
        cacheKey,
        async () => {
          const { tickets, total } = await ticketService.getUserTickets(userId, {
            page,
            limit,
            status,
            category,
            search,
            sortBy,
          });
          return {
            tickets,
            pagination: { total, page, limit, pages: Math.ceil(total / limit) },
          };
        },
        30
      );

      res.json(payload);
    } catch (error) {
      next(error);
    }
  }

  async getTicketDetail(req, res, next) {
    try {
      setPrivateNoCache(res);
      const userId = extractUserId(req);
      if (!userId) return next(AppError.unauthorized('Authentication required', 'ERR_UNAUTHORIZED'));

      const ticketId = parseTicketId(req.params);
      const isAdmin = isStaffOrAdmin(req.user?.role);
      const cacheKey = `tickets:detail:${ticketId}`;
      const ticket = await getOrSetCache(
        cacheKey,
        () => ticketService.getTicketDetail(ticketId, userId, isAdmin),
        30
      );
      const ownerId =
        ticket?.user?.id ||
        ticket?.user?.publicId ||
        (typeof ticket?.user === 'string' ? ticket.user : '');
      if (ownerId !== String(userId) && !isAdmin) {
        throw AppError.forbidden('Forbidden', 'ERR_TICKET_FORBIDDEN');
      }
      if (ticket?.deletedByUser && !isAdmin) {
        throw AppError.forbidden('This ticket has been deleted', 'ERR_TICKET_DELETED');
      }
      res.json(ticket);
    } catch (error) {
      next(error);
    }
  }

  async getTicketMessages(req, res, next) {
    try {
      setPrivateNoCache(res);
      const userId = extractUserId(req);
      if (!userId) return next(AppError.unauthorized('Authentication required', 'ERR_UNAUTHORIZED'));

      const ticketId = parseTicketId(req.params);
      const isAdmin = isStaffOrAdmin(req.user?.role);
      const queryParsed = getMessagesQuerySchema.safeParse(req.query);
      if (!queryParsed.success) {
        throw AppError.badRequest(
          'Invalid query parameters',
          'ERR_MESSAGES_QUERY_INVALID',
          queryParsed.error.flatten()
        );
      }
      await verifyTicketAccess(ticketId, userId, isAdmin);

      const { limit, before, since } = queryParsed.data;
      const hasPagination = limit !== undefined || before !== undefined || since !== undefined;
      const scope = isAdmin ? 'admin' : 'public';
      const cacheKey = hasPagination
        ? `tickets:messages:${ticketId}:${scope}:${limit || 50}:${before || ''}:${since || ''}`
        : `tickets:messages:${ticketId}:${scope}`;
      const messages = await getOrSetCache(
        cacheKey,
        () => ticketService.getTicketMessages(ticketId, userId, isAdmin, queryParsed.data),
        30
      );
      res.json(messages);
    } catch (error) {
      next(error);
    }
  }

  async getMentionsSearch(req, res, next) {
    try {
      setPrivateNoCache(res);
      const userId = extractUserId(req);
      if (!userId) return next(AppError.unauthorized('Authentication required', 'ERR_UNAUTHORIZED'));

      const cacheKey = `mentions:search:${userId}`;
      const mentions = await getOrSetCache(cacheKey, () => ticketService.getMentions(userId), 60);
      res.json(mentions);
    } catch (error) {
      next(error);
    }
  }

  async getTicketMentions(req, res, next) {
    try {
      setPrivateNoCache(res);
      const userId = extractUserId(req);
      if (!userId) return next(AppError.unauthorized('Authentication required', 'ERR_UNAUTHORIZED'));

      const ticketId = parseTicketId(req.params);
      const isAdmin = isStaffOrAdmin(req.user?.role);
      const t = await verifyTicketAccess(ticketId, userId, isAdmin);

      const ownerId = t.user?.publicId || userId;
      const cacheKey = `mentions:ticket:${ticketId}:${ownerId}`;
      const mentions = await getOrSetCache(cacheKey, () => ticketService.getMentions(ownerId), 60);
      res.json(mentions);
    } catch (error) {
      next(error);
    }
  }

  async sendMessage(req, res, next) {
    try {
      setPrivateNoCache(res);
      const userId = extractUserId(req);
      if (!userId) return next(AppError.unauthorized('Authentication required', 'ERR_UNAUTHORIZED'));
      const ticketId = parseTicketId(req.params);
      const isAdmin = isStaffOrAdmin(req.user?.role);
      const parsed = sendTicketMessageSchema.safeParse(req.body);
      if (!parsed.success) {
        throw AppError.badRequest(
          'Invalid message payload',
          'ERR_MESSAGE_VALIDATION_FAILED',
          parsed.error.flatten()
        );
      }
      const result = await ticketService.sendTicketMessage(ticketId, userId, parsed.data.body, isAdmin, req.user?.role);
      const ownerId = result.ownerPublicId || String(userId);
      await invalidateTicketCaches(ticketId, ownerId, true);
      const publicTicketId = result.ticket.publicId || ticketId;
      await writeAudit(req, 'ticket.reply', 'ticket', publicTicketId, {
        ticketId: publicTicketId,
        targetUserId: ownerId,
        audience: 'both',
        messagePreview: parsed.data.body.substring(0, 50),
      });
      await logUserActivity(req, 'ticket.reply', { ticketId: publicTicketId });
      await publishEvent(`ticket:${publicTicketId}`, {
        type: 'TICKET_MESSAGE',
        ticketId: publicTicketId,
        message: result.message,
      });
      await publishTicketUpdate(publicTicketId, result.ticket, result.status);
      res.json({ ok: true, message: result.message, status: result.status });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req, res, next) {
    try {
      setPrivateNoCache(res);
      const userId = extractUserId(req);
      if (!userId) return next(AppError.unauthorized('Authentication required', 'ERR_UNAUTHORIZED'));

      const ticketId = parseTicketId(req.params);
      const isAdmin = isStaffOrAdmin(req.user?.role);
      const parsed = updateTicketStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        throw AppError.badRequest(
          'Invalid status payload',
          'ERR_STATUS_VALIDATION_FAILED',
          parsed.error.flatten()
        );
      }
      const result = await ticketService.updateTicketStatus(ticketId, userId, parsed.data.action, isAdmin);
      const ownerId = result.ownerPublicId || String(userId);
      await invalidateTicketCaches(ticketId, ownerId, false);
      const publicTicketId = result.ticket.publicId || ticketId;
      const changes = { status: { old: result.oldStatus, new: result.ticket.status } };
      await writeAudit(req, 'ticket.status_change', 'ticket', publicTicketId, {
        ticketId: publicTicketId,
        targetUserId: ownerId,
        audience: 'both',
        changes,
      });
      await logUserActivity(req, 'ticket.status_change', { ticketId: publicTicketId, changes });
      await publishTicketUpdate(publicTicketId, result.ticket, result.ticket.status);
      if (parsed.data.action === 'reopen' && result.oldStatus !== 'open') sendTicketReopenedEmail(ownerId, result.ticket);

      res.json({ ok: true, status: result.ticket.status });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new TicketController();
