const Server = require('../../models/Server');
const User = require('../../models/User');
const clientApi = require('../../services/pterodactylClient');
const { getCache, setCache, deleteCache, deleteCachePattern } = require('../../lib/redis');
const AppError = require('../../utils/AppError');

const SUBUSERS_CACHE_TTL_SECONDS = 30;
const OWNER_PERMISSIONS = ['*'];

function subusersCacheKey(identifier) {
  return `ptero:subusers:${identifier}`;
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function extractSubuserEmails(subusers) {
  return [
    ...new Set(
      (Array.isArray(subusers) ? subusers : [])
        .map((entry) => normalizeEmail(entry?.email))
        .filter(Boolean)
    ),
  ];
}

function powerSignalPermission(signal) {
  if (signal === 'start') return 'control.start';
  if (signal === 'restart') return 'control.restart';
  return 'control.stop';
}

function hasPermission(access, required) {
  if (!access) return false;
  if (access.role === 'admin' || access.role === 'owner') return true;
  const perms = Array.isArray(access.permissions) ? access.permissions : [];
  if (perms.includes('*')) return true;
  if (!required) return true;
  if (Array.isArray(required)) {
    return required.some((perm) => perms.includes(perm));
  }
  return perms.includes(required);
}

function assertPermission(access, required) {
  if (!hasPermission(access, required)) {
    throw AppError.forbidden(
      'You do not have permission to perform this action',
      'ERR_SUBUSER_FORBIDDEN'
    );
  }
}

function assertCanGrantPermissions(access, requestedPermissions) {
  if (!access || access.role === 'admin' || access.role === 'owner') return;
  const missing = (Array.isArray(requestedPermissions) ? requestedPermissions : []).filter(
    (perm) => !hasPermission(access, perm)
  );
  if (missing.length > 0) {
    throw AppError.forbidden(
      'You cannot grant permissions that you do not hold',
      'ERR_SUBUSER_PRIVILEGE_ESCALATION'
    );
  }
}

async function invalidateSubusersCache(identifier) {
  if (!identifier) return;
  await deleteCache(subusersCacheKey(identifier));
}

async function invalidateUserServerLists(emails = []) {
  const uniqueEmails = [...new Set(emails.map(normalizeEmail).filter(Boolean))];
  if (uniqueEmails.length === 0) return;
  const users = await User.find({ email: { $in: uniqueEmails } }).select('publicId').lean();
  await Promise.all(
    users
      .filter((u) => u.publicId)
      .map((u) => deleteCachePattern(`api:servers:${u.publicId}:*`))
  );
}

async function syncServerSubuserEmails(serverDbId, subusers) {
  const emails = extractSubuserEmails(subusers);
  await Server.updateOne({ _id: serverDbId }, { $set: { subuserEmails: emails } });
  return emails;
}

async function getCachedSubusers(identifier) {
  if (!identifier) return [];
  if (!clientApi.isClientApiConfigured()) return null;
  const key = subusersCacheKey(identifier);
  const cached = await getCache(key);
  if (Array.isArray(cached)) return cached;
  try {
    const subusers = await clientApi.listSubusers(identifier);
    if (!Array.isArray(subusers)) return null;
    await setCache(key, subusers, SUBUSERS_CACHE_TTL_SECONDS);
    return subusers;
  } catch (err) {
    process.stderr.write(`[ServerPermissions] Failed to fetch subusers: ${err?.message || err}\n`);
    return null;
  }
}

async function resolveUserServerAccess(user, server) {
  if (!user || !server) return null;
  const ownerId = server.owner?._id || server.owner;
  if (ownerId && String(ownerId) === String(user._id)) {
    return { role: 'owner', permissions: OWNER_PERMISSIONS, subuserUuid: null };
  }
  if (!server.identifier) return null;
  const userEmail = normalizeEmail(user.email);
  if (!userEmail) return null;

  const subusers = await getCachedSubusers(server.identifier);
  if (subusers === null) {
    return null;
  }
  const match = subusers.find((entry) => normalizeEmail(entry?.email) === userEmail);
  const knownEmails = Array.isArray(server.subuserEmails) ? server.subuserEmails : [];

  if (!match) {
    if (knownEmails.includes(userEmail)) {
      await Server.updateOne({ _id: server._id }, { $pull: { subuserEmails: userEmail } });
    }
    return null;
  }

  if (!knownEmails.includes(userEmail)) {
    await Server.updateOne({ _id: server._id }, { $addToSet: { subuserEmails: userEmail } });
  }

  return {
    role: 'subuser',
    permissions: Array.isArray(match.permissions) ? match.permissions : [],
    subuserUuid: match.uuid || null,
  };
}

function sanitizeDatabaseForAccess(db, access) {
  if (!db) return db;
  if (hasPermission(access, 'database.view_password')) return db;
  return { ...db, password: null };
}

module.exports = {
  OWNER_PERMISSIONS,
  normalizeEmail,
  extractSubuserEmails,
  powerSignalPermission,
  hasPermission,
  assertPermission,
  assertCanGrantPermissions,
  invalidateSubusersCache,
  invalidateUserServerLists,
  syncServerSubuserEmails,
  getCachedSubusers,
  resolveUserServerAccess,
  sanitizeDatabaseForAccess,
};
