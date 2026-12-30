const User = require('../../../models/User');
const PendingUpdate = require('../../../models/PendingUpdate');
const AppError = require('../../../utils/AppError');
const { checkUserExists, updatePanelUser } = require('../../../services/pterodactyl');
const { withEntityLock } = require('../../../lib/entityLock');
const { invalidateUserCaches, invalidateAdminUserListCaches } = require('../../../utils/userCacheInvalidation');
const { writeAudit } = require('../../../middleware/audit');
const { extractAdminActor } = require('../../../utils/controllerHelpers');
const { isValidEntityId, formatPublicEntity } = require('../../../utils/publicId');
const { toSafeString, pickAllowedFields, computeFieldDiffs } = require('../../../utils/safeFields');
const { onCoinsChanged } = require('../../billing/billing.coinHooks');
const { roundCoins } = require('../../billing/billing.pricing');
const { safeSendEmail } = require('../../../lib/emailNotifications');
const { applyBanToUser } = require('./users.admin.ban.service');
const { deleteUser } = require('./users.admin.delete.service');

const RESOURCE_KEYS = ['diskMb', 'memoryMb', 'cpuPercent', 'backups', 'databases', 'allocations', 'serverSlots'];
const RESOURCE_LABELS = {
  diskMb: { label: 'Disk', unit: ' MB' },
  memoryMb: { label: 'Memory', unit: ' MB' },
  cpuPercent: { label: 'CPU', unit: '%' },
  backups: { label: 'Backups', unit: '' },
  databases: { label: 'Databases', unit: '' },
  allocations: { label: 'Allocations', unit: '' },
  serverSlots: { label: 'Server Slots', unit: '' },
};

function withUserLock(rawId, fn) {
  return withEntityLock(User, rawId, 'user:mutation', 5000, fn, {
    notFoundMessage: 'User not found',
    notFoundCode: 'ERR_USER_NOT_FOUND',
    errorMessage: 'Operation in progress, please retry',
    errorCode: 'ERR_CONCURRENT_TRANSACTION',
    statusCode: 409,
  });
}

async function invalidateTargetUserCaches(targetUserId) {
  await Promise.all([
    invalidateUserCaches(targetUserId),
    invalidateAdminUserListCaches(),
  ]);
}

const updateUser = async (req, id, data) => {
  if (!isValidEntityId(String(id), 'user')) throw new AppError('User not found', 404, 'ERR_USER_NOT_FOUND');

  return withUserLock(id, async (canonical) => {
    const user = await User.findById(canonical._id);
    if (!user) throw new AppError('User not found', 404, 'ERR_USER_NOT_FOUND');

    const isSelf = user.publicId === req.user?.sub;
    if (isSelf && data?.role && data.role !== 'admin') throw new AppError('You cannot demote your own admin role.', 403, 'ERR_ADMIN_SELF_DEMOTE');
    if (isSelf && data?.ban?.isBanned === true) throw new AppError('You cannot ban your own account.', 403, 'ERR_ADMIN_SELF_BAN');

    const originalUser = user.toObject();
    const { role, resources, coins, email, username, firstName, lastName, referralCode, ban, emailVerified } = data;
    const setFields = {};

    if (role) setFields.role = role;
    if (typeof coins === 'number' && Number.isFinite(coins)) setFields.coins = roundCoins(coins);
    if (typeof emailVerified === 'boolean') setFields.emailVerified = emailVerified;

    const safeResources = resources && typeof resources === 'object' ? pickAllowedFields(resources, RESOURCE_KEYS) : null;
    if (safeResources && Object.keys(safeResources).length > 0) {
      for (const [k, v] of Object.entries(safeResources)) setFields[`resources.${k}`] = v;
    }

    const oldEmail = user.email;
    const oldUsername = user.username;
    const cleanEmail = email !== undefined ? toSafeString(email).trim().toLowerCase() : undefined;
    const cleanUsername = username !== undefined ? toSafeString(username).trim() : undefined;
    const emailChanged = Boolean(cleanEmail && cleanEmail !== oldEmail);
    const usernameChanged = Boolean(cleanUsername && cleanUsername !== oldUsername);

    if (emailChanged) {
      const existing = await User.findOne({ email: { $eq: cleanEmail } }).select('_id').lean();
      if (existing) throw AppError.conflict('Email already in use by another user.', 'ERR_EMAIL_IN_USE');
    }
    if (usernameChanged) {
      const existing = await User.findOne({ _id: { $ne: user._id }, username: { $eq: cleanUsername } })
        .collation({ locale: 'en', strength: 2 })
        .select('_id')
        .lean();
      if (existing) throw AppError.conflict('Username already in use by another user.', 'ERR_USERNAME_IN_USE');
    }
    if (emailChanged || usernameChanged) {
      const pterodactylCheck = await checkUserExists(cleanEmail || oldEmail, cleanUsername || oldUsername, user.pterodactylUserId);
      if (pterodactylCheck.emailExists) throw new AppError('Email already exists in Pterodactyl panel.', 409, 'ERR_PTERO_EMAIL_EXISTS');
      if (pterodactylCheck.usernameExists) throw new AppError('Username already exists in Pterodactyl panel.', 409, 'ERR_PTERO_USERNAME_EXISTS');
    }

    if (emailChanged) setFields.email = cleanEmail;
    if (usernameChanged) setFields.username = cleanUsername;
    if (firstName !== undefined) setFields.firstName = toSafeString(firstName);
    if (lastName !== undefined) setFields.lastName = toSafeString(lastName);

    if (typeof referralCode === 'string') {
      const desired = referralCode.trim().toUpperCase();
      const exists = await User.findOne({ referralCode: { $eq: desired } }).select('publicId').lean();
      if (exists && exists.publicId !== user.publicId) {
        throw new AppError('Referral code is already in use by another user.', 409, 'ERR_REFERRAL_CODE_IN_USE');
      }
      setFields.referralCode = desired;
    }

    const updated = await User.findByIdAndUpdate(
      user._id,
      Object.keys(setFields).length > 0 ? { $set: setFields } : {},
      { returnDocument: 'after' }
    );

    if (ban && typeof ban === 'object') {
      const banStateChanged = typeof ban.isBanned === 'boolean' && ban.isBanned !== Boolean(originalUser.ban?.isBanned);
      if (banStateChanged) {
        await applyBanToUser(req, updated, {
          isBanned: ban.isBanned,
          reason: typeof ban.reason === 'string' ? ban.reason : (updated.ban?.reason || ''),
          untilOverride: ban.until === undefined ? updated.ban?.until : ban.until,
        });
      } else {
        const banMetaSet = {};
        if (typeof ban.reason === 'string') banMetaSet['ban.reason'] = ban.reason;
        if (ban.until !== undefined) banMetaSet['ban.until'] = ban.until ? new Date(ban.until) : null;
        if (Object.keys(banMetaSet).length > 0) await User.updateOne({ _id: user._id }, { $set: banMetaSet });
      }
    }

    if (updated.pterodactylUserId && (emailChanged || usernameChanged || firstName !== undefined || lastName !== undefined)) {
      const payload = { email: updated.email, username: updated.username, first_name: updated.firstName, last_name: updated.lastName };
      try {
        await updatePanelUser(updated.pterodactylUserId, payload);
      } catch (updateErr) {
        process.stderr.write(`[users.admin.mutation] updatePanelUser failed for ${updated.publicId}: ${updateErr?.message || updateErr}\n`);
        await PendingUpdate.create({ pterodactylUserId: updated.pterodactylUserId, payload: JSON.stringify(payload) }).catch((puErr) => {
          process.stderr.write(`[users.admin.mutation] PendingUpdate create failed: ${puErr?.message || puErr}\n`);
        });
      }
    }

    const finalDoc = await User.findById(user._id, { passwordHash: 0, tfaSecret: 0, tfaBackupCodes: 0 }).lean();
    const tracked = ['role', 'coins', 'email', 'username', 'firstName', 'lastName', 'referralCode', 'emailVerified'];
    const changes = computeFieldDiffs(
      {
        role,
        coins: setFields.coins,
        email: emailChanged ? cleanEmail : undefined,
        username: usernameChanged ? cleanUsername : undefined,
        firstName: firstName !== undefined ? toSafeString(firstName) : undefined,
        lastName: lastName !== undefined ? toSafeString(lastName) : undefined,
        referralCode: setFields.referralCode,
        emailVerified: typeof emailVerified === 'boolean' ? emailVerified : undefined,
      },
      originalUser,
      finalDoc,
      tracked
    );
    if (safeResources) {
      for (const [k, v] of Object.entries(computeFieldDiffs(safeResources, originalUser.resources || {}, finalDoc.resources || {}, RESOURCE_KEYS))) {
        changes[k] = { old: v.old ?? 0, new: v.new };
      }
    }

    const actor = extractAdminActor(req);
    await writeAudit(req, 'admin.user.update', 'user', finalDoc.publicId, {
      changes,
      targetUserId: finalDoc.publicId,
      targetUsername: finalDoc.username,
      targetEmail: finalDoc.email,
      ...actor,
    });
    await invalidateTargetUserCaches(finalDoc.publicId);
    if (changes.coins) {
      const delta = roundCoins(Number(changes.coins.new) - Number(changes.coins.old));
      await onCoinsChanged({ userId: finalDoc._id, delta, balanceAfter: changes.coins.new, type: 'admin_adjust', description: 'Admin balance adjustment', meta: { adminId: actor?.adminId || null } });
      if (finalDoc.email) {
        await safeSendEmail('coinsAdjustedByAdmin', finalDoc.email, {
          delta: delta > 0 ? `+${delta}` : String(delta),
          oldBalance: roundCoins(changes.coins.old),
          newBalance: roundCoins(changes.coins.new),
          reason: 'Adjusted by administrator',
        });
      }
    }
    if (finalDoc.email && changes.role) {
      await safeSendEmail('accountRoleChanged', finalDoc.email, {
        oldRole: String(changes.role.old || 'user'),
        newRole: String(changes.role.new || 'user'),
      });
    }
    if (finalDoc.email) {
      const resDiffs = RESOURCE_KEYS
        .filter((k) => changes[k])
        .map((k) => {
          const meta = RESOURCE_LABELS[k] || { label: k, unit: '' };
          return `${meta.label}: ${changes[k].old}${meta.unit} to ${changes[k].new}${meta.unit}`;
        });
      if (resDiffs.length > 0) {
        await safeSendEmail('resourcesAdjustedByAdmin', finalDoc.email, {
          changesSummary: resDiffs.join(', '),
        });
      }
    }
    return { user: formatPublicEntity(finalDoc, 'user') };
  });
};

const banUser = async (req, id, { isBanned, reason, durationMinutes }) => {
  if (!isValidEntityId(String(id), 'user')) throw new AppError('User not found', 404, 'ERR_USER_NOT_FOUND');

  return withUserLock(id, async (canonical) => {
    const user = await User.findById(canonical._id);
    if (!user) throw new AppError('User not found', 404, 'ERR_USER_NOT_FOUND');
    const nextBan = await applyBanToUser(req, user, { isBanned, reason, durationMinutes });
    await invalidateTargetUserCaches(user.publicId);
    return { ok: true, ban: formatPublicEntity(nextBan) };
  });
};

module.exports = { updateUser, banUser, deleteUser };
