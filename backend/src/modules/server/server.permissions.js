const Server = require('../../models/Server');
const User = require('../../models/User');
const clientApi = require('../../services/pterodactylClient');
const { getCache, setCache, deleteCache } = require('../../lib/redis');
const { bumpCacheVersions, bumpCacheVersion } = require('../../utils/cacheVersion');
const AppError = require('../../utils/AppError');

const SUBUSERS_CACHE_TTL_SECONDS = 30;
const SUBUSERS_NEGATIVE_TTL_SECONDS = 8;
const subusersInFlight = new Map();
const OWNER_PERMISSIONS = ['*'];
const STAFF_SUPPORT_PERMISSIONS = Object.freeze([
  'control.console',
  'control.start',
  'control.stop',
  'control.restart',
  'file.read',
  'file.read-content',
  'backup.read',
  'database.read',
  'allocation.read',
  'schedule.read',
  'user.read',
  'activity.read',
]);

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

async function invalidateSubusersCache(identifier, serverPublicId = null) {
  const ops = [];
  if (identifier) ops.push(deleteCache(subusersCacheKey(identifier)));
  if (serverPublicId) ops.push(bumpCacheVersion(`server:detail:${serverPublicId}`));
  if (ops.length > 0) await Promise.all(ops);
}

async function invalidateUserServerLists(emails = []) {
  const uniqueEmails = [...new Set(emails.map(normalizeEmail).filter(Boolean))];
  if (uniqueEmails.length === 0) return;
  const users = await User.find({ email: { $in: uniqueEmails } }).select('publicId').lean();
  const namespaces = users.filter((u) => u.publicId).map((u) => `api:servers:${u.publicId}`);
  if (namespaces.length > 0) await bumpCacheVersions(namespaces);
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
  if (cached && typeof cached === 'object' && cached.__failed === true) return null;
  if (subusersInFlight.has(key)) return subusersInFlight.get(key);
  const promise = (async () => {
    try {
      const subusers = await clientApi.listSubusers(identifier);
      if (!Array.isArray(subusers)) {
        await setCache(key, { __failed: true }, SUBUSERS_NEGATIVE_TTL_SECONDS);
        return null;
      }
      await setCache(key, subusers, SUBUSERS_CACHE_TTL_SECONDS);
      return subusers;
    } catch (err) {
      process.stderr.write(`[ServerPermissions] Failed to fetch subusers: ${err?.message || err}\n`);
      await setCache(key, { __failed: true }, SUBUSERS_NEGATIVE_TTL_SECONDS).catch((cacheErr) => {
        process.stderr.write(`[ServerPermissions] Negative cache write failed: ${cacheErr?.message || cacheErr}\n`);
      });
      return null;
    } finally {
      subusersInFlight.delete(key);
    }
  })();
  subusersInFlight.set(key, promise);
  return promise;
}

async function resolveUserServerAccess(user, server, { syncEmails = true } = {}) {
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
    if (syncEmails && knownEmails.includes(userEmail)) {
      await Server.updateOne({ _id: server._id }, { $pull: { subuserEmails: userEmail } });
    }
    return null;
  }

  if (syncEmails && !knownEmails.includes(userEmail)) {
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
  STAFF_SUPPORT_PERMISSIONS,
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
