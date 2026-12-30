const Ticket = require('../../../models/Ticket');
const TicketMessage = require('../../../models/TicketMessage');
const User = require('../../../models/User');
const { buildIdFilter, isValidPublicId } = require('../../../utils/publicId');
const AppError = require('../../../utils/AppError');
const { deleteCache, deleteCachePattern, publishEvent } = require('../../../lib/redis');
const { withEntityLock } = require('../../../lib/entityLock');
const { writeAudit } = require('../../../middleware/audit');
const { sendMailTemplate } = require('../../../lib/mail');
const avatarService = require('../../../services/avatarService');
const { extractUserId } = require('../../../utils/controllerHelpers');
const { isAdminRole } = require('../../../lib/roles');
const { sanitizeTicketMentions } = require('../../../utils/ticketMentions');

const getMessages = async (id, queryParam = {}) => {
  const limit = Math.min(100, Math.max(1, parseInt(queryParam.limit, 10) || 50));
  const before = queryParam.before;
  const since = queryParam.since;

  const ticketDoc = await Ticket.findOne(buildIdFilter(id)).select('_id publicId').lean();
  if (!ticketDoc) throw AppError.notFound('Ticket not found', 'ERR_TICKET_NOT_FOUND');

  const query = { ticket: ticketDoc._id };
  const beforeId = typeof before === 'string' && isValidPublicId(before, 'message') ? before.trim() : null;
  const sinceId = typeof since === 'string' && isValidPublicId(since, 'message') ? since.trim() : null;
  if (beforeId) {
    const bMsg = await TicketMessage.findOne({ ...buildIdFilter(beforeId), ticket: ticketDoc._id }).select('_id').lean();
    if (bMsg) query._id = { $lt: bMsg._id };
  }
  if (sinceId) {
    const sMsg = await TicketMessage.findOne({ ...buildIdFilter(sinceId), ticket: ticketDoc._id }).select('_id').lean();
    if (sMsg) query._id = { ...query._id, $gt: sMsg._id };
  }

  const messages = await TicketMessage.find(query)
    .select('publicId ticket author authorRole body internal createdAt')
    .sort({ _id: -1 })
    .limit(limit + 1)
    .populate('author', 'publicId username email profilePicture')
    .lean();

  const hasMore = messages.length > limit;
  if (hasMore) messages.pop();

  const publicTicketId = ticketDoc.publicId;
  const mappedMessages = messages.reverse().map((m) => {
    const publicMsgId = m.publicId;
    let author = m.author;
    if (author && typeof author === 'object') {
      const authorPublicId = author.publicId;
      const { _id: _aid, publicId: _apid, ...rawAuthor } = author;
      author = {
        ...rawAuthor,
        id: authorPublicId,
        profilePicture: avatarService.resolveAvatar(author),
      };
    }
    const { _id: _mid, publicId: _mpid, __v: _version, ...msgData } = m;
    return {
      ...msgData,
      id: publicMsgId,
      ticket: publicTicketId,
      author,
    };
  });

  return {
    messages: mappedMessages,
    hasMore,
  };
};

const addMessage = async (id, data, req) => {
  const adminId = extractUserId(req);
  if (!adminId) throw AppError.unauthorized('Authentication required', 'ERR_UNAUTHORIZED');

  const { body, internal } = data || {};

  return withEntityLock(Ticket, id, 'ticket:mutation', 5000, async (canonical) => {
    const [t, adminDoc] = await Promise.all([
      Ticket.findById(canonical._id).populate('user', 'email username publicId'),
      User.findOne(buildIdFilter(adminId)).select('_id').lean(),
    ]);
    if (!t) throw AppError.notFound('Ticket not found', 'ERR_TICKET_NOT_FOUND');
    if (!adminDoc) throw AppError.unauthorized('Authentication required', 'ERR_UNAUTHORIZED');
    if (t.deletedByUser) throw AppError.forbidden('Ticket is deleted', 'ERR_TICKET_DELETED');

    const isInternal = Boolean(internal);

    const sanitizedBody = await sanitizeTicketMentions(body.trim(), t.user?.publicId || adminId);

    const replyNow = new Date();
    const savedMsg = await TicketMessage.create({
      ticket: t._id,
      author: adminDoc._id,
      authorRole: isAdminRole(req.user?.role) ? 'admin' : 'staff',
      body: sanitizedBody,
      internal: isInternal,
      createdAt: replyNow,
    });

    t.updatedAt = replyNow;
    if (!isInternal) {
      if (!t.firstAdminReplyAt) t.firstAdminReplyAt = replyNow;
      t.lastAdminReplyAt = replyNow;
      if (t.status === 'open') t.status = 'pending';
    }
    await t.save();

    if (!isInternal) {
      const capturedOwnerEmail = t.user?.email;
      const capturedOwnerUsername = t.user?.username;
      const capturedTitle = t.title;
      const capturedCategory = t.category;
      const capturedPriority = t.priority;
      const capturedStatus = t.status;
      const capturedTicketId = t.publicId;
      const capturedBody = body;

      setImmediate(async () => {
        try {
          if (capturedOwnerEmail) {
            let frontendHost = process.env.FRONTEND_URL || '';
            if (frontendHost && !frontendHost.startsWith('http')) frontendHost = `https://${frontendHost}`;

            let statusBg = '#2b2512';
            let statusColor = '#fde047';
            let statusBorder = '#453413';
            if (capturedStatus === 'open') {
              statusBg = '#102a1d';
              statusColor = '#86efac';
              statusBorder = '#144026';
            } else if (capturedStatus === 'resolved') {
              statusBg = '#18253a';
              statusColor = '#93c5fd';
              statusBorder = '#1a396b';
            } else if (capturedStatus === 'closed') {
              statusBg = '#303030';
              statusColor = '#AAAAAA';
              statusBorder = '#404040';
            }

            await sendMailTemplate({
              to: capturedOwnerEmail,
              templateKey: 'ticketReply',
              data: {
                username: capturedOwnerUsername,
                title: capturedTitle,
                snippet: String(capturedBody).slice(0, 200),
                ticketId: capturedTicketId,
                category: String(capturedCategory).charAt(0).toUpperCase() + String(capturedCategory).slice(1),
                priority: String(capturedPriority).charAt(0).toUpperCase() + String(capturedPriority).slice(1),
                status: String(capturedStatus).charAt(0).toUpperCase() + String(capturedStatus).slice(1),
                statusBg,
                statusColor,
                statusBorder,
                frontendUrl: frontendHost,
              },
            });
          }
        } catch (mailErr) {
          await writeAudit(null, 'ticket.email.send_failed', 'ticket', capturedTicketId, {
            error: mailErr.message,
            stage: 'admin_reply',
            success: false,
            severity: 'ERROR',
            category: 'system_event',
          }).catch((auditErr) => {
            process.stderr.write(`[tickets.messages] mail fail audit error: ${auditErr?.message || auditErr}\n`);
          });
        }
      });
    }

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
      deleteCache(`tickets:admin:detail:${t.publicId}`),
      deleteCache(`tickets:detail:${t.publicId}`),
      deleteCachePattern(`tickets:messages:${id}:*`),
      deleteCachePattern(`tickets:messages:${t.publicId}:*`),
    ]);

    await savedMsg.populate('author', 'publicId username email profilePicture');
    const publicMsgId = savedMsg.publicId;
    const publicTicketId = t.publicId;
    const rawMsg = savedMsg.toObject ? savedMsg.toObject() : { ...savedMsg };
    let author = rawMsg.author;
    if (author && typeof author === 'object') {
      const authorPublicId = author.publicId;
      const { _id: _aid, publicId: _apid, ...rawAuthor } = author;
      author = {
        ...rawAuthor,
        id: authorPublicId,
        profilePicture: avatarService.resolveAvatar(author),
      };
    }
    const { _id: _mid, publicId: _mpid, __v: _version, ...msgData } = rawMsg;
    const msgObj = {
      ...msgData,
      id: publicMsgId,
      ticket: publicTicketId,
      author,
    };

    if (!isInternal) {
      await publishEvent(`ticket:${publicTicketId}`, {
        type: 'TICKET_MESSAGE',
        ticketId: publicTicketId,
        message: msgObj,
      });
      await publishEvent(`ticket:${publicTicketId}`, {
        type: 'TICKET_UPDATED',
        ticketId: publicTicketId,
        status: t.status,
        priority: t.priority,
        updatedAt: t.updatedAt,
      });
      await publishEvent(`ticket:${publicTicketId}`, {
        type: 'TICKET_STATUS',
        ticketId: publicTicketId,
        status: t.status,
      });
    }

    await writeAudit(req, 'admin.ticket.reply', 'ticket', publicTicketId, {
      isInternal,
      subject: t.title,
      targetUserId: isInternal ? null : (t.user?.publicId || null),
      messagePreview: body.substring(0, 50),
    });

    return { ok: true, message: msgObj, status: t.status };
  }, {
    notFoundMessage: 'Ticket not found',
    notFoundCode: 'ERR_TICKET_NOT_FOUND',
    errorMessage: 'Message send in progress, please wait',
    errorCode: 'ERR_TICKET_RATE_LIMIT',
    statusCode: 429,
  });
};

module.exports = {
  getMessages,
  addMessage,
};
