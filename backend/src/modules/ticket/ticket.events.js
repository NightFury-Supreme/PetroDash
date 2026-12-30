const User = require('../../models/User');
const { sendMailTemplate } = require('../../lib/mail');
const { deleteCache, deleteCachePattern, publishEvent } = require('../../lib/redis');
const { writeAudit } = require('../../middleware/audit');
const { buildIdFilter } = require('../../utils/publicId');
const { safeSendEmail, buildActionUrl } = require('../../lib/emailNotifications');

async function invalidateTicketCaches(ticketId, userId, clearMessages = false) {
  const uStr = String(userId);
  const ops = [
    deleteCache(`tickets:user:counts:${uStr}`),
    deleteCachePattern(`tickets:mine:${uStr}:*`),
    deleteCachePattern('tickets:admin:list:*'),
    deleteCachePattern('tickets:admin:counts:*'),
  ];
  if (ticketId) {
    ops.push(
      deleteCache(`tickets:detail:${ticketId}`),
      deleteCache(`tickets:admin:detail:${ticketId}`),
      deleteCachePattern(`mentions:ticket:${ticketId}:*`)
    );
  }
  if (clearMessages && ticketId) {
    ops.push(deleteCachePattern(`tickets:messages:${ticketId}:*`));
  }
  await Promise.allSettled(ops);
}

function sendTicketCreatedEmail(userId, ticket) {
  const publicTicketId = ticket?.publicId;
  setImmediate(async () => {
    try {
      const u = await User.findOne(buildIdFilter(userId)).select('email username').lean();
      if (!u || !u.email) return;
      const frontendUrl = (process.env.FRONTEND_URL || '').replace(/^(?!https?:\/\/)/, 'https://');
      await sendMailTemplate({
        to: u.email,
        templateKey: 'ticketCreated',
        data: {
          username: u.username,
          title: ticket.title,
          ticketId: publicTicketId,
          category: String(ticket.category).charAt(0).toUpperCase() + String(ticket.category).slice(1),
          priority: String(ticket.priority).charAt(0).toUpperCase() + String(ticket.priority).slice(1),
          frontendUrl,
        },
      });
    } catch (mailErr) {
      writeAudit(null, 'ticket.email.send_failed', 'ticket', publicTicketId, {
        error: mailErr.message,
        success: false,
        severity: 'ERROR',
        category: 'system_event',
      }).catch((audErr) => {
        process.stderr.write(`[Ticket] mail audit failed: ${audErr.message}\n`);
      });
    }
  });
}

async function publishTicketUpdate(ticketId, ticket, status) {
  const publicTicketId = ticket?.publicId || ticketId;
  if (!publicTicketId) return;
  await publishEvent(`ticket:${publicTicketId}`, {
    type: 'TICKET_UPDATED',
    ticketId: publicTicketId,
    status: status || ticket?.status,
    priority: ticket?.priority,
    updatedAt: ticket?.updatedAt,
  });
  await publishEvent(`ticket:${publicTicketId}`, {
    type: 'TICKET_STATUS',
    ticketId: publicTicketId,
    status: status || ticket?.status,
  });
}

async function sendTicketReopenedEmail(ownerIdOrUser, ticket) {
  const publicTicketId = ticket?.publicId;
  if (!publicTicketId) return;
  try {
    const owner = ownerIdOrUser && typeof ownerIdOrUser === 'object' && ownerIdOrUser.email
      ? ownerIdOrUser
      : await User.findOne(buildIdFilter(ownerIdOrUser)).select('email username').lean();
    if (!owner?.email) return;
    await safeSendEmail('ticketReopened', owner.email, {
      username: owner.username || 'User',
      ticketNumber: publicTicketId,
      ticketSubject: ticket.title || 'Support Ticket',
      actionUrl: buildActionUrl(`/tickets/${publicTicketId}`),
    });
  } catch (err) {
    process.stderr.write(`[Ticket] reopen email failed for ${publicTicketId}: ${err?.message || err}\n`);
  }
}

module.exports = {
  invalidateTicketCaches,
  sendTicketCreatedEmail,
  sendTicketReopenedEmail,
  publishTicketUpdate,
};
