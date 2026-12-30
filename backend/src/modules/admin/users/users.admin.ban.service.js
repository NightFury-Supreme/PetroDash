const Server = require('../../../models/Server');
const UserSession = require('../../../models/UserSession');
const AppError = require('../../../utils/AppError');
const { suspendServer, unsuspendServer } = require('../../../services/pterodactyl');
const { deleteCache, setCache, publishEvent } = require('../../../lib/redis');
const { invalidateServerCaches } = require('../../../utils/serverCacheInvalidation');
const { sendMailTemplate } = require('../../../lib/mail');
const { safeSendEmail } = require('../../../lib/emailNotifications');
const { assertStaffCanManageTarget } = require('../../../lib/roles');
const { writeAudit } = require('../../../middleware/audit');
const { extractUserId, extractAdminActor } = require('../../../utils/controllerHelpers');
const { buildIdFilter } = require('../../../utils/publicId');
const { isServerHourlyMode } = require('../../billing/billing.pricing');
const { flushPendingUsage } = require('../../billing/billing.metering');

async function revokeSessionsForBan(userDoc) {
  const sessions = await UserSession.find({ userId: userDoc._id }).select('publicId').lean();
  if (sessions.length > 0) {
    await UserSession.deleteMany({ userId: userDoc._id });
    for (const s of sessions) {
      await deleteCache(`session:valid:${s.publicId}`);
      await setCache(`session:valid:${s.publicId}`, false, 3600);
    }
  }
  await Promise.all([
    deleteCache(`admin:user:${userDoc.publicId}:sessions`),
    deleteCache(`user:${userDoc.publicId}:sessions`),
  ]);
}

async function applyBanToUser(req, user, { isBanned, reason, durationMinutes, untilOverride = undefined }) {
  if (!user.ban) user.ban = {};
  assertStaffCanManageTarget(req, user);
  const requesterId = extractUserId(req);
  if (isBanned && requesterId === user.publicId) {
    throw AppError.badRequest('ERR_ADMIN_SELF_BAN');
  }

  const nextBanned = Boolean(isBanned);
  const nextReason = nextBanned ? (reason || '') : '';
  let nextUntil = null;
  if (nextBanned) {
    if (untilOverride !== undefined) {
      nextUntil = untilOverride ? new Date(untilOverride) : null;
    } else if (durationMinutes != null) {
      nextUntil = new Date(Date.now() + Number(durationMinutes || 0) * 60 * 1000);
    }
  }
  const actorDoc = requesterId ? await user.constructor.findOne(buildIdFilter(requesterId)).select('_id').lean() : null;

  const banSet = {
    'ban.isBanned': nextBanned,
    'ban.reason': nextReason,
    'ban.until': nextUntil,
    'ban.by': actorDoc ? actorDoc._id : null,
  };
  await user.constructor.updateOne({ _id: user._id }, { $set: banSet });
  user.ban = { isBanned: nextBanned, reason: nextReason, until: nextUntil, by: banSet['ban.by'] };

  if (nextBanned) {
    await revokeSessionsForBan(user).catch((revErr) => {
      process.stderr.write(`[users.admin.ban] revokeSessionsForBan failed for ${user.publicId}: ${revErr?.message || revErr}\n`);
    });
  }

  const queryFilter = nextBanned
    ? { owner: user._id }
    : { owner: user._id, suspensionReason: 'account_banned' };
  const servers = await Server.find(queryFilter).populate('owner', 'publicId coins').lean();
  const updatedServerIds = [];

  for (const s of servers) {
    if (nextBanned && isServerHourlyMode(s)) {
      await flushPendingUsage(s, { clearMeter: true, forceFlush: true, reason: 'account_banned' }).catch((flushErr) => {
        process.stderr.write(`[users.admin.ban] ban flush failed for ${s.publicId}: ${flushErr?.message || flushErr}\n`);
      });
    }
    let panelOk = !s.panelServerId;
    if (s.panelServerId) {
      try {
        if (nextBanned) await suspendServer(s.panelServerId);
        else await unsuspendServer(s.panelServerId);
        panelOk = true;
      } catch (panelError) {
        process.stderr.write(`[users.admin.ban] panel ${nextBanned ? 'suspend' : 'unsuspend'} failed for ${s.publicId}: ${panelError?.message || panelError}\n`);
        await writeAudit(requesterId, nextBanned ? 'server.suspend_failed' : 'server.unsuspend_failed', 'server', s.publicId || String(s.panelServerId), {
          error: panelError?.message || 'panel_error',
          panelServerId: s.panelServerId,
        }).catch((auditErr) => {
          process.stderr.write(`[users.admin.ban] panel fail audit error: ${auditErr?.message || auditErr}\n`);
        });
      }
    }
    if (panelOk) {
      const updateSet = nextBanned
        ? { status: 'suspended', suspended: true, suspendedAt: s.suspendedAt || new Date(), suspendedUntil: null, suspensionReason: 'account_banned' }
        : { status: 'active', suspended: false, suspendedAt: null, suspendedUntil: null, suspensionReason: null };
      await Server.updateOne({ _id: s._id }, { $set: updateSet });
      updatedServerIds.push(s.publicId);
    }
    await invalidateServerCaches({ userId: user.publicId, publicServerId: s.publicId }).catch((cacheErr) => {
      process.stderr.write(`[users.admin.ban] invalidateServerCaches failed for ${s.publicId}: ${cacheErr?.message || cacheErr}\n`);
    });
    if (panelOk) {
      await publishEvent(`user:${user.publicId}:servers`, {
        type: nextBanned ? 'SERVER_UPDATED' : 'SERVER_ACTIVE',
        serverId: s.publicId,
      }).catch((pubErr) => {
        process.stderr.write(`[users.admin.ban] publishEvent failed for ${s.publicId}: ${pubErr?.message || pubErr}\n`);
      });
    }
  }

  if (nextBanned) {
    if (user.email) {
      await sendMailTemplate({
        to: user.email,
        templateKey: 'accountBanned',
        data: { username: user.username, reason: user.ban.reason || '', until: user.ban.until ? user.ban.until.toISOString() : 'lifetime' },
      }).catch((mailErr) => {
        process.stderr.write(`[users.admin.ban] ban email failed for ${user.publicId}: ${mailErr?.message || mailErr}\n`);
      });
    }
  } else if (user.email) {
    await safeSendEmail('accountUnbanned', user.email, { username: user.username || 'User' });
  }

  const actor = extractAdminActor(req);
  await writeAudit(req, nextBanned ? 'admin.user.ban' : 'admin.user.unban', 'user', user.publicId, {
    targetUserId: user.publicId,
    targetUsername: user.username,
    targetEmail: user.email,
    updatedServerCount: updatedServerIds.length,
    ...(nextBanned ? {
      reason: user.ban.reason || null,
      banUntil: user.ban.until ? user.ban.until.toISOString() : null,
      durationMinutes: durationMinutes != null ? Number(durationMinutes) : null,
      permanent: nextUntil == null,
    } : {}),
    ...actor,
  });

  return user.ban;
}

module.exports = { applyBanToUser, revokeSessionsForBan };
