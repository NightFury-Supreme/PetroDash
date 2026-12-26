const mongoose = require('mongoose');
const User = require('../../../models/User');
const UserSession = require('../../../models/UserSession');
const Server = require('../../../models/Server');
const VerificationToken = require('../../../models/VerificationToken');
const PendingDeletion = require('../../../models/PendingDeletion');
const UserPlan = require('../../../models/UserPlan');
const CoinTransaction = require('../../../models/CoinTransaction');
const Ticket = require('../../../models/Ticket');
const TicketMessage = require('../../../models/TicketMessage');
const EarnSession = require('../../../models/EarnSession');
const Subscription = require('../../../models/Subscription');
const GiftRedemption = require('../../../models/GiftRedemption');
const AppError = require('../../../utils/AppError');
const { deleteServer: deletePanelServer, deletePanelUser } = require('../../../services/pterodactyl');
const { deleteCache } = require('../../../lib/redis');
const { withEntityLock } = require('../../../lib/entityLock');
const { invalidateUserCaches, invalidateAdminUserListCaches } = require('../../../utils/userCacheInvalidation');
const { invalidateServerCaches } = require('../../../utils/serverCacheInvalidation');
const { sendMailTemplate } = require('../../../lib/mail');
const { writeAudit } = require('../../../middleware/audit');
const { extractAdminActor } = require('../../../utils/controllerHelpers');
const { isValidEntityId } = require('../../../utils/publicId');
const { isServerHourlyMode } = require('../../billing/billing.pricing');
const { flushPendingUsage } = require('../../billing/billing.metering');

async function invalidateTargetUserCaches(targetUserId) {
  await Promise.all([
    invalidateUserCaches(targetUserId),
    invalidateAdminUserListCaches(),
  ]);
}

const deleteUser = async (req, id) => {
  if (!isValidEntityId(String(id), 'user')) {
    throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
  }

  return withEntityLock(User, id, 'user:mutation', 10000, async (canonical) => {
    const user = await User.findById(canonical._id);
    if (!user) {
      throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
    }
    if (user.publicId === req.user?.sub) {
      throw AppError.forbidden('Cannot delete your own admin account', 'ERR_ADMIN_SELF_DELETE');
    }

    const servers = await Server.find({ owner: user._id })
      .populate('eggId', 'publicId')
      .populate('locationId', 'publicId');
    let deletedServers = 0;
    let pendingServerDeletions = 0;

    for (const server of servers) {
      if (isServerHourlyMode(server)) {
        await flushPendingUsage(server, { clearMeter: true, forceFlush: true, reason: 'user_deleted' }).catch((flushErr) => {
          process.stderr.write(`[users.admin.delete] flush failed for ${server.publicId}: ${flushErr?.message || flushErr}\n`);
        });
      }
      if (server.panelServerId) {
        try {
          await deletePanelServer(server.panelServerId);
        } catch (panelError) {
          process.stderr.write(`[users.admin.delete] panel delete server failed for ${server.panelServerId}: ${panelError?.message || panelError}\n`);
          pendingServerDeletions++;
          await PendingDeletion.create({ resourceType: 'server', panelId: server.panelServerId }).catch((pdErr) => {
            process.stderr.write(`[users.admin.delete] PendingDeletion server failed: ${pdErr?.message || pdErr}\n`);
          });
        }
      }
      await Server.deleteOne({ _id: server._id });
      deletedServers++;
    }

    let pendingUserDeletion = false;
    if (user.pterodactylUserId) {
      try {
        await deletePanelUser(user.pterodactylUserId);
      } catch (panelError) {
        process.stderr.write(`[users.admin.delete] panel delete user failed for ${user.pterodactylUserId}: ${panelError?.message || panelError}\n`);
        pendingUserDeletion = true;
        await PendingDeletion.create({ resourceType: 'user', panelId: user.pterodactylUserId }).catch((pdErr) => {
          process.stderr.write(`[users.admin.delete] PendingDeletion user failed: ${pdErr?.message || pdErr}\n`);
        });
      }
    }

    const sessions = await UserSession.find({ userId: user._id }).select('publicId').lean();
    const tickets = await Ticket.find({ userId: user._id }).select('_id').lean();
    const ticketIds = tickets.map((t) => t._id);

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await User.deleteOne({ _id: user._id }, { session });
        await UserSession.deleteMany({ userId: user._id }, { session });
        await VerificationToken.deleteMany({ userId: user._id }, { session });
        await UserPlan.deleteMany({ userId: user._id }, { session });
        await CoinTransaction.deleteMany({ userId: user._id }, { session });
        await EarnSession.deleteMany({ userId: user._id }, { session });
        await Subscription.deleteMany({ userId: user._id }, { session });
        await GiftRedemption.deleteMany({ userId: user._id }, { session });
        if (ticketIds.length > 0) {
          await TicketMessage.deleteMany({ ticketId: { $in: ticketIds } }, { session });
        }
        await TicketMessage.updateMany({ senderId: user._id }, { $set: { senderId: null } }, { session });
        await Ticket.deleteMany({ userId: user._id }, { session });
      });
    } finally {
      await session.endSession();
    }

    await Promise.all(sessions.map((s) => deleteCache(`session:valid:${s.publicId}`)));

    if (user.email) {
      await sendMailTemplate({
        to: user.email,
        templateKey: 'accountDeletedByAdmin',
        data: { username: user.username },
      }).catch((mailErr) => {
        process.stderr.write(`[users.admin.delete] deletion email failed for ${user.publicId}: ${mailErr?.message || mailErr}\n`);
      });
    }

    const actor = extractAdminActor(req);
    const publicUserId = user.publicId;
    const auditPayload = {
      serversDeleted: deletedServers,
      pendingServerDeletions,
      pendingUserDeletion,
      ...actor,
    };
    await writeAudit(req, 'admin.user.delete', 'user', publicUserId, {
      targetUserId: publicUserId,
      targetUsername: user.username,
      targetEmail: user.email,
      ...auditPayload,
    });

    await invalidateTargetUserCaches(publicUserId);
    await Promise.all(
      servers.map((s) =>
        invalidateServerCaches({
          userId: publicUserId,
          publicServerId: s.publicId,
          eggId: s.eggId?.publicId || null,
          locationId: s.locationId?.publicId || null,
        })
      )
    );

    return {
      ok: true,
      success: true,
      code: 'SUCCESS_USER_DELETED',
      serversDeleted: deletedServers,
      totalServers: servers.length,
      pendingCleanup: pendingServerDeletions > 0 || pendingUserDeletion,
    };
  }, {
    notFoundMessage: 'User not found',
    notFoundCode: 'ERR_USER_NOT_FOUND',
    errorMessage: 'Operation in progress, please retry',
    errorCode: 'ERR_CONCURRENT_TRANSACTION',
    statusCode: 409,
  });
};

module.exports = { deleteUser };
