const Ticket = require('../../../models/Ticket');
const TicketMessage = require('../../../models/TicketMessage');
const User = require('../../../models/User');
const { deleteCache, deleteCachePattern, publishEvent } = require('../../../lib/redis');
const { withEntityLock } = require('../../../lib/entityLock');
const AppError = require('../../../utils/AppError');
const { writeAudit } = require('../../../middleware/audit');
const { sendMailTemplate } = require('../../../lib/mail');
const { sendTicketReopenedEmail } = require('../../ticket/ticket.events');
const { isStaffOrAdmin } = require('../../../lib/roles');
const { isValidEntityId, buildIdFilter } = require('../../../utils/publicId');

const updateTicket = async (id, data, req) => {
  if (!isValidEntityId(id, 'ticket')) {
    throw AppError.badRequest('Invalid ticket ID format', 'ERR_INVALID_ID');
  }

  return withEntityLock(Ticket, id, 'ticket:mutation', 5000, async (canonical) => {
    const { status, assignee, priority, tags, deletedByUser } = data || {};
    const t = await Ticket.findById(canonical._id)
      .populate('user', 'email username publicId')
      .populate('assignee', 'publicId username email');
    if (!t) throw AppError.notFound('Ticket not found', 'ERR_TICKET_NOT_FOUND');

    const originalTicket = t.toObject();
    const oldAssigneePubId = t.assignee?.publicId || null;
    let formattedAssignee = t.assignee?.publicId
      ? { id: t.assignee.publicId, username: t.assignee.username, email: t.assignee.email }
      : null;
    let newAssigneePubId = oldAssigneePubId;
    let changed = false;

    if (status !== undefined && ['open', 'pending', 'resolved', 'closed'].includes(status)) {
      if (t.status === 'closed' && status === 'resolved') {
        throw AppError.badRequest('Cannot resolve a closed ticket. Please reopen it first.', 'ERR_CANNOT_RESOLVE_CLOSED');
      }

      if (t.status !== status && (status === 'resolved' || status === 'closed')) {
        const capturedOwnerEmail = t.user?.email;
        const capturedOwnerUsername = t.user?.username;
        const capturedTitle = t.title;
        const capturedCategory = t.category;
        const capturedPriority = t.priority;
        const capturedTicketId = t.publicId;
        const capturedStatus = status;

        setImmediate(async () => {
          try {
            if (capturedOwnerEmail) {
              let frontendHost = process.env.FRONTEND_URL || '';
              if (frontendHost && !frontendHost.startsWith('http')) frontendHost = `https://${frontendHost}`;
              await sendMailTemplate({
                to: capturedOwnerEmail,
                templateKey: capturedStatus === 'resolved' ? 'ticketResolved' : 'ticketClosed',
                data: {
                  username: capturedOwnerUsername,
                  title: capturedTitle,
                  ticketId: capturedTicketId,
                  category: String(capturedCategory).charAt(0).toUpperCase() + String(capturedCategory).slice(1),
                  priority: String(capturedPriority).charAt(0).toUpperCase() + String(capturedPriority).slice(1),
                  frontendUrl: frontendHost,
                },
              });
            }
          } catch (mailErr) {
            await writeAudit(null, 'ticket.email.send_failed', 'ticket', capturedTicketId, {
              error: mailErr.message,
              stage: 'status_update',
              success: false,
              severity: 'ERROR',
              category: 'system_event',
            }).catch((auditErr) => {
              process.stderr.write(`[tickets.mutation] mail fail audit error: ${auditErr?.message || auditErr}\n`);
            });
          }
        });
      } else if (t.status !== status && status === 'open' && (t.status === 'resolved' || t.status === 'closed')) {
        const capturedOwner = t.user?.email ? { email: t.user.email, username: t.user.username } : t.user?.publicId;
        const capturedTicket = { publicId: t.publicId, title: t.title };
        setImmediate(() => { sendTicketReopenedEmail(capturedOwner, capturedTicket); });
      }

      t.status = status;
      if (status === 'closed') t.closedAt = t.closedAt || new Date();
      else t.closedAt = null;
      changed = true;
    }

    if (priority !== undefined && ['low', 'medium', 'high'].includes(priority)) {
      t.priority = priority;
      changed = true;
    }

    if (assignee !== undefined) {
      if (assignee) {
        if (!isValidEntityId(assignee, 'user')) {
          throw AppError.badRequest('Invalid assignee ID format', 'ERR_INVALID_ID');
        }
        const assigneeDoc = await User.findOne(buildIdFilter(assignee))
          .select('_id publicId username email role')
          .lean();
        if (!assigneeDoc) {
          throw AppError.notFound('Assignee not found', 'ERR_USER_NOT_FOUND');
        }
        if (!isStaffOrAdmin(assigneeDoc.role)) {
          throw AppError.badRequest('Assignee must be a staff or admin user', 'ERR_VALIDATION_FAILED');
        }
        t.assignee = assigneeDoc._id;
        newAssigneePubId = assigneeDoc.publicId;
        formattedAssignee = {
          id: assigneeDoc.publicId,
          username: assigneeDoc.username,
          email: assigneeDoc.email,
        };
      } else {
        t.assignee = null;
        newAssigneePubId = null;
        formattedAssignee = null;
      }
      changed = true;
    }

    if (Array.isArray(tags)) {
      t.tags = tags.slice(0, 20);
      changed = true;
    }

    if (typeof deletedByUser === 'boolean') {
      t.deletedByUser = deletedByUser;
      changed = true;
    }

    if (changed) {
      t.updatedAt = new Date();
      await t.save();

      const publicTicketId = t.publicId;
      const uStr = t.user?.publicId || String(t.user?._id || t.user || '');
      await Promise.allSettled([
        deleteCache('tickets:admin:list::::::newest:1:10'),
        deleteCache('tickets:admin:list::::::newest:1:20'),
        deleteCache('tickets:admin:list::::::newest:1:50'),
        deleteCache('tickets:admin:list::open::::newest:1:10'),
        deleteCache('tickets:admin:list::in_progress::::newest:1:10'),
        deleteCache('tickets:admin:list::closed::::newest:1:10'),
        deleteCache('tickets:admin:counts:all'),
        deleteCachePattern('tickets:admin:list:*'),
        deleteCachePattern('tickets:admin:counts:*'),
        deleteCache(`tickets:mine:${uStr}:1:10::::::`),
        deleteCache(`tickets:mine:${uStr}:1:20::::::`),
        deleteCache(`tickets:mine:${uStr}:1:50::::::`),
        deleteCache(`tickets:mine:${uStr}:1:10:open:::::`),
        deleteCache(`tickets:mine:${uStr}:1:10:closed:::::`),
        deleteCachePattern(`tickets:mine:${uStr}:*`),
        deleteCache(`tickets:user:counts:${uStr}`),
        deleteCache(`tickets:admin:detail:${id}`),
        deleteCache(`tickets:detail:${id}`),
        deleteCachePattern(`tickets:messages:${id}:*`),
        deleteCachePattern(`tickets:messages:${publicTicketId}:*`),
        deleteCache(`tickets:admin:detail:${publicTicketId}`),
        deleteCache(`tickets:detail:${publicTicketId}`),
      ]);

      const updatePayload = {
        type: 'TICKET_UPDATED',
        ticketId: publicTicketId,
        status: t.status,
        priority: t.priority,
        assignee: formattedAssignee,
        tags: t.tags || [],
        deletedByUser: t.deletedByUser,
        updatedAt: t.updatedAt,
      };
      await publishEvent(`ticket:${publicTicketId}`, updatePayload);

      if (status !== undefined) {
        await publishEvent(`ticket:${publicTicketId}`, { type: 'TICKET_STATUS', ticketId: publicTicketId, status: t.status });
      }

      const changes = {};
      if (status !== undefined && status !== originalTicket.status) changes.status = { old: originalTicket.status, new: status };
      if (priority !== undefined && priority !== originalTicket.priority) changes.priority = { old: originalTicket.priority, new: priority };
      if (assignee !== undefined && oldAssigneePubId !== newAssigneePubId) {
        changes.assignee = { old: oldAssigneePubId, new: newAssigneePubId };
      }
      if (Array.isArray(tags) && JSON.stringify(originalTicket.tags || []) !== JSON.stringify(tags.slice(0, 20))) {
        changes.tags = { old: originalTicket.tags || [], new: tags.slice(0, 20) };
      }
      if (typeof deletedByUser === 'boolean' && deletedByUser !== originalTicket.deletedByUser) {
        changes.deletedByUser = { old: originalTicket.deletedByUser, new: deletedByUser };
      }

      await writeAudit(req, 'admin.ticket.update', 'ticket', publicTicketId, {
        changes,
        subject: t.title,
        targetUserId: t.user?.publicId || null,
      });
    }

    return { ok: true, status: t.status, priority: t.priority };
  }, {
    notFoundMessage: 'Ticket not found',
    notFoundCode: 'ERR_TICKET_NOT_FOUND',
    errorMessage: 'Ticket update in progress, please wait',
    errorCode: 'ERR_TICKET_RATE_LIMIT',
    statusCode: 429,
  });
};

const deleteTicket = async (id, req) => {
  if (!isValidEntityId(id, 'ticket')) {
    throw AppError.badRequest('Invalid ticket ID format', 'ERR_INVALID_ID');
  }

  return withEntityLock(Ticket, id, 'ticket:mutation', 5000, async (canonical) => {
    const result = await Ticket.findByIdAndDelete(canonical._id).populate('user', 'publicId');
    if (!result) throw AppError.notFound('Ticket not found', 'ERR_TICKET_NOT_FOUND');

    await TicketMessage.deleteMany({ ticket: result._id });

    const publicId = result.publicId;

    const uStr = result.user?.publicId || null;
    const userOps = uStr
      ? [
          deleteCache(`tickets:mine:${uStr}:1:10::::::`),
          deleteCache(`tickets:mine:${uStr}:1:20::::::`),
          deleteCache(`tickets:mine:${uStr}:1:50::::::`),
          deleteCache(`tickets:mine:${uStr}:1:10:open:::::`),
          deleteCache(`tickets:mine:${uStr}:1:10:closed:::::`),
          deleteCachePattern(`tickets:mine:${uStr}:*`),
          deleteCache(`tickets:user:counts:${uStr}`),
        ]
      : [];

    await Promise.allSettled([
      deleteCache('tickets:admin:list::::::newest:1:10'),
      deleteCache('tickets:admin:list::::::newest:1:20'),
      deleteCache('tickets:admin:list::::::newest:1:50'),
      deleteCache('tickets:admin:list::open::::newest:1:10'),
      deleteCache('tickets:admin:list::in_progress::::newest:1:10'),
      deleteCache('tickets:admin:list::closed::::newest:1:10'),
      deleteCache('tickets:admin:counts:all'),
      deleteCachePattern('tickets:admin:list:*'),
      deleteCachePattern('tickets:admin:counts:*'),
      ...userOps,
      deleteCache(`tickets:admin:detail:${publicId}`),
      deleteCache(`tickets:detail:${publicId}`),
      deleteCachePattern(`tickets:messages:${publicId}:*`),
      deleteCachePattern(`mentions:ticket:${publicId}:*`),
      deleteCache('tickets:admin:categories:usage'),
    ]);

    await writeAudit(req, 'admin.ticket.delete', 'ticket', publicId, {
      title: result.title,
      subject: result.title,
      targetUserId: result.user?.publicId || null,
    });

    await publishEvent(`ticket:${publicId}`, { type: 'TICKET_UPDATED', ticketId: publicId, deleted: true });

    return { ok: true };
  }, {
    notFoundMessage: 'Ticket not found',
    notFoundCode: 'ERR_TICKET_NOT_FOUND',
    errorMessage: 'Ticket deletion in progress, please wait',
    errorCode: 'ERR_TICKET_RATE_LIMIT',
    statusCode: 429,
  });
};

module.exports = {
  updateTicket,
  deleteTicket,
};
