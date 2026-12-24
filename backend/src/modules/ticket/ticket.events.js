const User = require('../../models/User');
const { sendMailTemplate } = require('../../lib/mail');
const { deleteCache, deleteCachePattern, publishEvent } = require('../../lib/redis');
const { writeAudit } = require('../../middleware/audit');
const { buildIdFilter } = require('../../utils/publicId');

async function invalidateTicketCaches(ticketId, userId, clearMessages = false) {
  const uStr = String(userId);
  const keys = [
    `tickets:user:counts:${uStr}`,
    'tickets:admin:counts:all',
    `tickets:mine:${uStr}:1:10::::::`,
    `tickets:mine:${uStr}:1:20::::::`,
    `tickets:mine:${uStr}:1:10:open:::::`,
    `tickets:mine:${uStr}:1:10:closed:::::`,
    'tickets:admin:list::::::newest:1:10',
    'tickets:admin:list::::::newest:1:20',
    'tickets:admin:list::open::::newest:1:10',
    'tickets:admin:list::in_progress::::newest:1:10',
    'tickets:admin:list::closed::::newest:1:10',
  ];
  const ops = keys.map((k) => deleteCache(k));
  ops.push(
    deleteCachePattern(`tickets:mine:${uStr}:*`),
    deleteCachePattern('tickets:admin:list:*'),
    deleteCachePattern('tickets:admin:counts:*')
  );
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
      }).catch(() => {});
    }
  });
}

async function publishTicketUpdate(ticketId, ticket, status) {
  const publicTicketId = ticket?.publicId || ticketId;
  if (!publicTicketId) return;
  const payload = {
    type: 'TICKET_UPDATED',
    ticketId: publicTicketId,
    status: status || ticket?.status,
    priority: ticket?.priority,
    updatedAt: ticket?.updatedAt,
  };
  await publishEvent(`ticket:${publicTicketId}`, payload);
  await publishEvent(`ticket:${publicTicketId}`, {
    type: 'TICKET_STATUS',
    ticketId: publicTicketId,
    status: status || ticket?.status,
  });
}

module.exports = {
  invalidateTicketCaches,
  sendTicketCreatedEmail,
  publishTicketUpdate,
};
