const AuditLog = require('../../models/AuditLog');
const User = require('../../models/User');
const Server = require('../../models/Server');
const { getOrSetCache } = require('../../lib/redis');
const { getCacheVersion } = require('../../utils/cacheVersion');
const { isStaffOrAdmin } = require('../../lib/roles');

const CACHE_TTL_SECONDS = 30;
const HIDDEN_USER_META_KEYS = [
  'ip',
  'sessionId',
  'userAgent',
  'location',
  'adminIp',
  'adminSessionId',
  'adminUserAgent',
  'adminId',
  'adminRole',
  'adminUsername',
  'performedByStaff',
  'suspendedByAdmin',
  'category',
  'responsePreview',
  'durationMs',
  'internalNote',
  'notes',
  'ownerId',
  'panelServerId',
  'pterodactylUserId',
  'pterodactylEggId',
  'actorEmail',
  'error',
  'stack',
  'stderr',
  'rawError',
  'smtpError',
  'panelError',
  'errorDetails',
  'audience',
  'adminProviderDetails',
  'providerDetails',
  'userSnapshot',
  'feeAmount',
  'feeCurrency',
  'taxAmount',
  'netAmount',
  'netCurrency',
  'settlementAmount',
  'settlementCurrency',
  'payerEmail',
  'payerName',
  'payerContactMasked',
  'payerId',
  'rateSource',
  'markupPercent',
  'roundingMode',
  'rawExchangeRate',
  'body',
  'template',
  'panelErr',
  'hasUser',
  'hasEgg',
  'hasLocation',
  'stage',
  'attempt',
  'attempts',
  'errorCode',
  'responseStatus',
  'webhookEvent',
  'eventType',
  'oldOwner',
  'oldEgg',
  'newEgg',
  'oldLocation',
  'newLocation',
  'oldLimits',
  'newLimits',
  'oldName',
  'newName',
  'commandLength',
];

class ActivityService {
  async getUserActivityLogs(userId, page, limit) {
    const user = await User.findOne({ publicId: userId }).select('publicId username role').lean();
    if (!user) return { data: [], pagination: { total: 0, page, limit, pages: 1 } };

    const pubId = user.publicId;
    const activityVer = await getCacheVersion(`user:activity:${pubId}`);
    const cacheKey = `user:activity:v${activityVer}:${pubId}:${page}:${limit}`;

    return getOrSetCache(
      cacheKey,
      async () => {
        const skip = (page - 1) * limit;

        const filter = {
          audience: { $in: ['user', 'both'] },
          $or: [
            { actorId: pubId },
            { targetUserId: pubId },
          ],
        };

        const [logs, total] = await Promise.all([
          AuditLog.find(filter)
            .select('publicId actorId actorRole actorUsername action severity category requestId sessionId resourceType resourceId targetUserId meta ip userAgent location method path statusCode success createdAt')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
          AuditLog.countDocuments(filter),
        ]);

        const serverIds = [
          ...new Set(
            logs
              .map((l) => (l.resourceType === 'server' && l.resourceId ? String(l.resourceId) : l.meta?.serverId ? String(l.meta.serverId) : null))
              .filter(Boolean)
          ),
        ];
        const serverMap = {};
        if (serverIds.length > 0) {
          const serverDocs = await Server.find({ publicId: { $in: serverIds } }).select('publicId name').lean();
          serverDocs.forEach((s) => {
            if (s.publicId) serverMap[s.publicId] = s.name;
          });
        }

        return {
          data: logs.map((log) => {
            const isModerationAction = Boolean(
              log.action.startsWith('admin.') ||
              log.action === 'server.suspend' ||
              log.action === 'server.unsuspend' ||
              log.meta?.performedByStaff === true ||
              log.meta?.suspendedByAdmin === true
            );

            const isStaff = Boolean(
              isModerationAction ||
              (isStaffOrAdmin(log.actorRole) && log.actorId && String(log.actorId) !== String(pubId))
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

            const actorUsername = isStaff ? null : (isSelf ? user.username : null);
            const actorRole = isStaff ? (log.actorRole === 'staff' ? 'staff' : 'admin') : (isSelf ? user.role : 'system');

            let ip = null;
            let userAgent = null;
            let sessionId = null;
            let location = null;

            if (isSelf) {
              const rawIp = log.ip || log.meta?.ip;
              if (rawIp && rawIp !== 'unknown') {
                let cleaned = String(rawIp).trim();
                if (cleaned.startsWith('::ffff:')) cleaned = cleaned.replace('::ffff:', '');
                if (cleaned === '::1') cleaned = '127.0.0.1';
                ip = cleaned;
              }
              const rawUa = log.userAgent || log.meta?.userAgent;
              userAgent = (rawUa && rawUa !== 'unknown') ? rawUa : null;
              sessionId = log.sessionId || log.meta?.sessionId || null;
              const rawLoc = log.location || log.meta?.location;
              location = (rawLoc && rawLoc !== 'Unknown Location') ? rawLoc : null;
            }

            const safeMeta = { ...(log.meta || {}) };
            HIDDEN_USER_META_KEYS.forEach((k) => { delete safeMeta[k]; });
            const resolvedServerId = log.resourceType === 'server' && log.resourceId
              ? String(log.resourceId)
              : (safeMeta.serverId ? String(safeMeta.serverId) : null);
            if (resolvedServerId) {
              safeMeta.serverId = resolvedServerId;
              safeMeta.serverName = safeMeta.serverName || serverMap[resolvedServerId] || safeMeta.targetName || undefined;
            }

            return {
              id: log.publicId,
              requestId: log.requestId || log.publicId,
              action: log.action,
              category: log.category,
              severity: log.severity,
              resourceType: log.resourceType || null,
              resourceId: log.resourceId || null,
              method: isSelf ? (log.method || null) : null,
              path: null,
              statusCode: isSelf ? (log.statusCode ?? null) : null,
              actorType,
              actorUsername,
              actorRole,
              sessionId,
              ip,
              userAgent,
              location,
              createdAt: log.createdAt,
              metadata: safeMeta,
              meta: safeMeta,
              success:
                log.success !== undefined
                  ? log.success
                  : !log.action.includes('failed') && !log.action.includes('error'),
            };
          }),
          pagination: { total, page, limit, pages: Math.ceil(total / limit) || 1 },
        };
      },
      CACHE_TTL_SECONDS
    );
  }
}

module.exports = new ActivityService();
