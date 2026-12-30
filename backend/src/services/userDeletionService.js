const mongoose = require('mongoose');
const User = require('../models/User');
const UserSession = require('../models/UserSession');
const Server = require('../models/Server');
require('../models/Egg');
require('../models/Location');
const VerificationToken = require('../models/VerificationToken');
const PendingUpdate = require('../models/PendingUpdate');
const UserPlan = require('../models/UserPlan');
const CoinTransaction = require('../models/CoinTransaction');
const Ticket = require('../models/Ticket');
const TicketMessage = require('../models/TicketMessage');
const EarnSession = require('../models/EarnSession');
const EarnRewardClaim = require('../models/EarnRewardClaim');
const Subscription = require('../models/Subscription');
const Gift = require('../models/Gift');
const GiftRedemption = require('../models/GiftRedemption');
const Payment = require('../models/Payment');
const { cleanupUserAvatars } = require('./avatarService');
const { setCache, deleteCache } = require('../lib/redis');
const { invalidateUserCaches, invalidateAdminUserListCaches } = require('../utils/userCacheInvalidation');
const { invalidateServerCaches } = require('../utils/serverCacheInvalidation');
const { cleanupExternalResources } = require('./userDeletionCleanup');

const SESSION_TOMBSTONE_TTL_SECONDS = 3600;

async function runDeletionTransaction(user) {
  const now = new Date();
  const emailsToScrub = [...new Set(
    [user.email, typeof user.email === 'string' ? user.email.trim().toLowerCase() : ''].filter(Boolean)
  )];
  let sessions = [];

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const txSessions = await UserSession.find({ userId: user._id }).select('publicId').session(session).lean();
      const txTickets = await Ticket.find({ user: user._id }).select('_id').session(session).lean();
      sessions = txSessions;
      const ticketIds = txTickets.map((t) => t._id);

      await User.deleteOne({ _id: user._id }, { session });
      await UserSession.deleteMany({ userId: user._id }, { session });
      await VerificationToken.deleteMany({ userId: user._id }, { session });
      await Server.deleteMany({ owner: user._id }, { session });
      if (user.pterodactylUserId) {
        await PendingUpdate.deleteMany({ pterodactylUserId: user.pterodactylUserId }, { session });
      }
      await UserPlan.deleteMany({ userId: user._id }, { session });
      await CoinTransaction.deleteMany({ userId: user._id }, { session });
      await EarnSession.deleteMany({ userId: user._id }, { session });
      await EarnRewardClaim.deleteMany({ userId: user._id }, { session });
      await GiftRedemption.deleteMany({ user: user._id }, { session });
      if (ticketIds.length > 0) {
        await TicketMessage.deleteMany({ ticket: { $in: ticketIds } }, { session });
      }
      await TicketMessage.updateMany({ author: user._id }, { $set: { author: null } }, { session });
      await Ticket.deleteMany({ user: user._id }, { session });
      await Ticket.updateMany({ assignee: user._id }, { $set: { assignee: null } }, { session });
      await Gift.updateMany({ createdBy: user._id }, { $unset: { createdBy: '' } }, { session });
      await User.updateMany({ referredBy: user._id }, { $unset: { referredBy: '' } }, { session });
      await User.updateMany({ 'ban.by': user._id }, { $set: { 'ban.by': null } }, { session });
      if (emailsToScrub.length > 0) {
        await Server.updateMany(
          { subuserEmails: { $in: emailsToScrub } },
          { $pull: { subuserEmails: { $in: emailsToScrub } } },
          { session }
        );
      }
      await Payment.updateMany(
        { userId: user._id },
        {
          $set: {
            userId: null,
            'meta.anonymized': true,
            'meta.anonymizedAt': now,
          },
          $unset: {
            'meta.ip': '',
            'meta.userAgent': '',
            'meta.userSnapshot': '',
            'meta.adminProviderDetails.payerEmail': '',
            'meta.adminProviderDetails.payerName': '',
            'meta.adminProviderDetails.payerContactMasked': '',
            'meta.providerDetails.payerId': '',
            'meta.providerDetails.upiMasked': '',
          },
        },
        { session }
      );
      await Subscription.updateMany(
        { userId: user._id, status: { $nin: ['canceled', 'expired'] } },
        {
          $set: {
            userId: null,
            status: 'canceled',
            cancelAtPeriodEnd: true,
            canceledAt: now,
            'meta.anonymized': true,
            'meta.anonymizedAt': now,
          },
          $unset: {
            'meta.ip': '',
            'meta.userAgent': '',
            'meta.userSnapshot': '',
            'meta.payerEmail': '',
            'meta.payerName': '',
          },
        },
        { session }
      );
      await Subscription.updateMany(
        { userId: user._id },
        {
          $set: {
            userId: null,
            'meta.anonymized': true,
            'meta.anonymizedAt': now,
          },
          $unset: {
            'meta.ip': '',
            'meta.userAgent': '',
            'meta.userSnapshot': '',
            'meta.payerEmail': '',
            'meta.payerName': '',
          },
        },
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  return sessions;
}

async function deleteUserAccountAndData(user, { logPrefix = 'userDeletion' } = {}) {
  const emailsToScrub = [...new Set(
    [user.email, typeof user.email === 'string' ? user.email.trim().toLowerCase() : ''].filter(Boolean)
  )];
  const [servers, subscriptions, subuserServers] = await Promise.all([
    Server.find({ owner: user._id })
      .populate('eggId', 'publicId')
      .populate('locationId', 'publicId')
      .lean(),
    Subscription.find({ userId: user._id, status: { $nin: ['canceled', 'expired'] } })
      .select('publicId provider providerSubscriptionId status')
      .lean(),
    emailsToScrub.length > 0
      ? Server.find({ subuserEmails: { $in: emailsToScrub }, owner: { $ne: user._id } })
        .populate('owner', 'publicId')
        .select('_id publicId identifier owner subuserEmails')
        .lean()
      : Promise.resolve([]),
  ]);

  const sessions = await runDeletionTransaction(user);

  const {
    pendingServerDeletions,
    pendingUserDeletion,
    pendingSubscriptionCancellations,
    pendingSubuserRemovals,
  } = await cleanupExternalResources(
    user,
    servers,
    subscriptions,
    subuserServers,
    emailsToScrub,
    logPrefix
  );

  const publicUserId = user.publicId;
  const cleanupTasks = [
    cleanupUserAvatars(publicUserId),
    ...sessions.map((s) => setCache(`session:valid:${s.publicId}`, false, SESSION_TOMBSTONE_TTL_SECONDS)),
    invalidateUserCaches(publicUserId),
    invalidateAdminUserListCaches(),
    deleteCache(`earn:status:${publicUserId}`),
    deleteCache(`earn:status:${user._id}`),
    deleteCache(`2fa:pending:${publicUserId}`),
    ...servers.map((s) =>
      invalidateServerCaches({
        userId: publicUserId,
        publicServerId: s.publicId,
        eggId: s.eggId?.publicId || null,
        locationId: s.locationId?.publicId || null,
      })
    ),
  ];
  const results = await Promise.allSettled(cleanupTasks);
  for (const res of results) {
    if (res.status === 'rejected') {
      process.stderr.write(`[${logPrefix}] post-delete cleanup failed for ${publicUserId}: ${res.reason?.message || res.reason}\n`);
    }
  }

  return {
    publicUserId,
    serversDeleted: servers.length,
    totalServers: servers.length,
    pendingServerDeletions,
    pendingUserDeletion,
    pendingSubscriptionCancellations,
    pendingSubuserRemovals,
    pendingCleanup: pendingServerDeletions > 0 || pendingUserDeletion || pendingSubscriptionCancellations > 0 || pendingSubuserRemovals > 0,
  };
}

module.exports = {
  deleteUserAccountAndData,
};
