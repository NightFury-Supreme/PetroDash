const User = require('../../../models/User');
const Server = require('../../../models/Server');
const AuditLog = require('../../../models/AuditLog');
const AppError = require('../../../utils/AppError');
const { getOrSetCache } = require('../../../lib/redis');
const { getCacheVersion } = require('../../../utils/cacheVersion');
const { isAdminRole, isStaffOrAdmin, assertStaffCanManageTarget } = require('../../../lib/roles');
const { isValidEntityId, buildIdFilter } = require('../../../utils/publicId');

const STAFF_HIDDEN_ACTIVITY_REGEX = /^(admin\.(settings|update|earn|egg|location|gift|coupon|plan|shop|billing|subscription|payment)\.|admin\.user\.(2fa|oauth|delete)\b|admin\.server\.command\b|auth\.(2fa|password)\.)/;

const getUserActivity = async (id, { page = 1, limit = 10 } = {}, req = null) => {
  const cleanId = String(id || '').trim();
  if (!isValidEntityId(cleanId, 'user')) {
    throw new AppError('User not found', 404, 'ERR_USER_NOT_FOUND');
  }

  const p = Math.max(1, parseInt(page, 10) || 1);
  const l = Math.min(Math.max(1, parseInt(limit, 10) || 10), 100);

  const userDoc = await User.findOne(buildIdFilter(cleanId)).select('publicId username role').lean();
  if (!userDoc) {
    throw new AppError('User not found', 404, 'ERR_USER_NOT_FOUND');
  }
  const viewerIsAdmin = !req?.user || isAdminRole(req.user.role);
  if (req?.user) assertStaffCanManageTarget(req, userDoc);

  const pubUserId = userDoc.publicId;
  const activityVer = await getCacheVersion(`admin:users:activity:${pubUserId}`);
  const cacheKey = `admin:users:activity:v${activityVer}:${viewerIsAdmin ? 'admin' : 'staff'}:${pubUserId}:${p}:${l}`;

  return getOrSetCache(
    cacheKey,
    async () => {
      const skip = (p - 1) * l;
      const filter = {
        audience: { $in: ['admin', 'both'] },
        $or: [
          { actorId: pubUserId },
          { targetUserId: pubUserId },
        ],
        ...(viewerIsAdmin ? {} : { action: { $not: STAFF_HIDDEN_ACTIVITY_REGEX } }),
      };

      const [logs, total] = await Promise.all([
        AuditLog.find(filter)
          .select('publicId actorId actorRole actorUsername action severity category requestId sessionId resourceType resourceId targetUserId meta ip userAgent location method path statusCode durationMs success createdAt')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(l)
          .lean(),
        AuditLog.countDocuments(filter),
      ]);

      const serverIds = [...new Set(logs.filter((lg) => lg.resourceType === 'server' && lg.resourceId).map((lg) => String(lg.resourceId)))];
      const serverMap = {};
      if (serverIds.length > 0) {
        const srvs = await Server.find({ publicId: { $in: serverIds } }).select('publicId name').lean();
        srvs.forEach((s) => { if (s.publicId) serverMap[s.publicId] = s.name; });
      }

      const userIds = new Set();
      logs.forEach((log) => {
        const rawMeta = log.meta || log.metadata || {};
        if (log.actorId) userIds.add(String(log.actorId));
        if (rawMeta.adminId) userIds.add(String(rawMeta.adminId));
        if (log.targetUserId) userIds.add(String(log.targetUserId));
      });

      const userMap = { [pubUserId]: { publicId: pubUserId, username: userDoc.username, role: userDoc.role } };
      if (userIds.size > 0) {
        const foundUsers = await User.find({ publicId: { $in: [...userIds] } })
          .select('username role publicId')
          .lean();
        foundUsers.forEach((u) => {
          if (u.publicId) {
            userMap[u.publicId] = u;
          }
        });
      }

      return {
        data: logs.map((log) => {
          const rawMeta = log.meta || log.metadata || {};
          const meta = { ...rawMeta };
          const actorIdStr = log.actorId ? String(log.actorId) : (rawMeta.adminId ? String(rawMeta.adminId) : null);
          if (actorIdStr && userMap[actorIdStr]) {
            meta.adminUsername = meta.adminUsername || userMap[actorIdStr].username;
            meta.adminRole = meta.adminRole || userMap[actorIdStr].role;
          }

          let resolvedIp = (log.ip && log.ip !== 'unknown' && log.ip !== '::1') ? log.ip : (meta.ip || log.ip);
          if (typeof resolvedIp === 'string') {
            resolvedIp = resolvedIp.trim();
            if (resolvedIp.startsWith('::ffff:')) resolvedIp = resolvedIp.replace('::ffff:', '');
            if (resolvedIp === '::1') resolvedIp = '127.0.0.1';
          }
          const resolvedUa = (log.userAgent && log.userAgent !== 'unknown') ? log.userAgent : (meta.userAgent || log.userAgent);

          const isStaff = Boolean(
            log.actorId !== pubUserId &&
            (isStaffOrAdmin(log.actorRole) || log.action.startsWith('admin.') || log.meta?.suspendedByAdmin || log.meta?.performedByStaff)
          );

          const isSystem = Boolean(
            !isStaff && (
              log.actorId === 'system' ||
              log.action.startsWith('server.compliance.') ||
              log.action.startsWith('server.auto_') ||
              log.action.startsWith('system.') ||
              (log.actorRole === 'system' && !log.action.startsWith('auth.'))
            )
          );

          const isSelf = !isStaff && !isSystem;
          const actorType = isSelf ? 'self' : isStaff ? 'staff' : 'system';

          const enrichedMeta = {
            ...meta,
            ...(log.resourceType === 'server' && log.resourceId && serverMap[String(log.resourceId)]
              ? { serverId: String(log.resourceId), serverName: meta.serverName || serverMap[String(log.resourceId)] }
              : {}),
          };

          const hideNetwork = !viewerIsAdmin && isStaff;
          return {
            id: log.publicId,
            action: log.action,
            category: log.category,
            severity: log.severity,
            actorType,
            actorId: actorIdStr,
            actorRole: log.actorRole || meta.adminRole,
            actorUsername: log.actorUsername || meta.adminUsername,
            resourceType: log.resourceType,
            resourceId: log.resourceId || null,
            targetUserId: log.targetUserId || null,
            requestId: log.requestId || log.publicId,
            method: log.method,
            path: log.path,
            statusCode: log.statusCode,
            durationMs: log.durationMs ?? null,
            sessionId: hideNetwork ? null : (log.sessionId || null),
            ip: hideNetwork ? null : resolvedIp,
            userAgent: hideNetwork ? null : resolvedUa,
            location: hideNetwork ? null : (log.location || meta.location || null),
            createdAt: log.createdAt,
            metadata: enrichedMeta,
            success: log.success !== undefined ? log.success : (!log.action.includes('failed') && !log.action.includes('error')),
          };
        }),
        pagination: {
          total,
          page: p,
          limit: l,
          pages: Math.ceil(total / l) || 1,
        },
      };
    },
    15
  );
};

module.exports = {
  getUserActivity,
};
