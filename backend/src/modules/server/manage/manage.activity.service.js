const AuditLog = require('../../../models/AuditLog');
const User = require('../../../models/User');
const { _flushAuditQueue } = require('../../../middleware/audit');
const clientApi = require('../../../services/pterodactylClient');
const { isAdminRole, isStaffOrAdmin } = require('../../../lib/roles');

const DEDUP_WINDOW_MS = 15000;
const ALLOWED_USER_META_KEYS = new Set([
  'source',
  'serverId',
  'serverName',
  'targetName',
  'changes',
  'file',
  'files',
  'root',
  'path',
  'location',
  'directory',
  'filename',
  'archive',
  'bytes',
  'count',
  'moved',
  'renamed',
  'url',
  'backupId',
  'name',
  'locked',
  'truncate',
  'ignored',
  'databaseId',
  'remote',
  'allocationId',
  'port',
  'address',
  'key',
  'value',
  'dockerImage',
  'scheduleId',
  'taskId',
  'action',
  'cron',
  'isActive',
  'onlyWhenOnline',
  'payload',
  'timeOffset',
  'continueOnFailure',
  'subuserId',
  'permissionCount',
  'permissions',
  'failedCount',
  'signal',
  'command',
  'reason',
  'status',
  'egg',
  'description',
  'charged',
  'hourlyRate',
  'intervalHours',
  'periods',
  'totalHours',
  'expiresAt',
  'unsuspended',
]);

function pickSafeUserMeta(rawMeta) {
  const safe = {};
  for (const key of Object.keys(rawMeta)) {
    if (!ALLOWED_USER_META_KEYS.has(key)) continue;
    safe[key] = rawMeta[key];
  }
  return safe;
}

function mapDashboardLog(log, server, userMap, { isAdmin, viewerIsFullAdmin = isAdmin, viewerId }) {
  const user = log.actorId ? userMap.get(String(log.actorId)) : null;
  const targetUser = log.targetUserId ? userMap.get(String(log.targetUserId)) : null;
  const email = user?.email || null;
  const username =
    log.actorUsername ||
    user?.username ||
    (log.actorRole === 'system' ? 'system' : 'unknown');
  const rawMeta = log.meta && typeof log.meta === 'object' ? log.meta : {};
  const serverName = rawMeta.serverName || server.name;
  const isStaffAction = Boolean(
    String(log.action || '').startsWith('admin.') ||
    log.action === 'server.suspend' ||
    log.action === 'server.unsuspend' ||
    isStaffOrAdmin(log.actorRole) ||
    rawMeta.performedByStaff === true ||
    rawMeta.suspendedByAdmin === true ||
    (log.targetUserId && log.actorId && String(log.targetUserId) !== String(log.actorId))
  );
  const isSelfViewer = Boolean(viewerId && log.actorId && String(log.actorId) === String(viewerId));
  const actorType = log.actorRole === 'system'
    ? 'system'
    : isStaffAction
      ? 'staff'
      : isSelfViewer
        ? 'self'
        : 'user';

  const meta = isAdmin
    ? {
        ...rawMeta,
        source: 'dashboard',
        serverId: server.publicId,
        serverName,
        targetName: rawMeta.targetName || serverName,
        ...(targetUser?.username ? { targetUsername: targetUser.username } : {}),
      }
    : {
        ...pickSafeUserMeta(rawMeta),
        source: 'dashboard',
        serverId: server.publicId,
        serverName,
        targetName: rawMeta.targetName || serverName,
      };

  const hideStaffNetwork = !viewerIsFullAdmin && actorType === 'staff';
  const canShowNetwork = !hideStaffNetwork && (isAdmin || actorType === 'self');
  const id = log.publicId || String(log._id);
  const createdAt = log.createdAt ? new Date(log.createdAt).toISOString() : null;
  const safeActorUsername = !isAdmin && actorType === 'staff' ? null : username;

  return {
    id,
    action: log.action,
    event: log.action,
    category: log.category || 'user_activity',
    severity: log.severity || 'INFO',
    success: typeof log.success === 'boolean' ? log.success : undefined,
    method: isAdmin ? (log.method || null) : null,
    path: isAdmin ? (log.path || null) : null,
    statusCode: isAdmin ? (log.statusCode ?? null) : null,
    durationMs: isAdmin ? (log.durationMs ?? null) : null,
    sessionId: canShowNetwork ? (log.sessionId || null) : null,
    resourceType: log.resourceType || 'server',
    resourceId: log.resourceId || server.publicId,
    targetUserId: isAdmin ? (log.targetUserId || null) : null,
    actorId: isAdmin ? (log.actorId || null) : null,
    actorRole: !isAdmin && actorType === 'staff' ? (log.actorRole === 'staff' ? 'staff' : 'admin') : (log.actorRole || user?.role || 'user'),
    actorUsername: safeActorUsername,
    actorType,
    source: 'dashboard',
    ip: canShowNetwork ? (log.ip || null) : null,
    userAgent: canShowNetwork ? (log.userAgent || null) : null,
    location: canShowNetwork ? (log.location || null) : null,
    isApi: false,
    requestId: log.requestId || id,
    properties: meta,
    meta,
    timestamp: createdAt,
    createdAt,
    actor: {
      username: safeActorUsername,
      email: viewerIsFullAdmin && isAdmin ? email : null,
      role: !isAdmin && actorType === 'staff' ? (log.actorRole === 'staff' ? 'staff' : 'admin') : (log.actorRole || user?.role || 'user'),
    },
  };
}

function shouldDropDuplicatePanelEvent(panelEntry, dashboardTimes) {
  if (!panelEntry.isApi || !panelEntry.timestamp) return false;
  const panelMs = new Date(panelEntry.timestamp).getTime();
  if (Number.isNaN(panelMs)) return false;
  return dashboardTimes.some((dashMs) => Math.abs(panelMs - dashMs) <= DEDUP_WINDOW_MS);
}

async function getMergedServerActivity({ server, identifier, isAdmin, actorRole = isAdmin ? 'admin' : 'user', viewerId = null, page = 1, perPage = 25 }) {
  await _flushAuditQueue();
  const viewerIsFullAdmin = isAdmin && isAdminRole(actorRole);

  const auditFilter = {
    resourceType: 'server',
    resourceId: server.publicId,
    audience: { $in: isAdmin ? ['admin', 'both'] : ['user', 'both'] },
  };

  const [auditDocs, panelResult] = await Promise.all([
    AuditLog.find(auditFilter)
      .select('publicId actorId actorRole actorUsername action severity category requestId sessionId resourceType resourceId targetUserId meta ip userAgent location method path statusCode success durationMs createdAt')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean(),
    clientApi.getActivityLogs(identifier, { page: 1, perPage: 50 }),
  ]);

  const userIds = [
    ...new Set(
      auditDocs
        .flatMap((d) => [d.actorId, d.targetUserId])
        .filter((id) => typeof id === 'string' && id.startsWith('usr_'))
    ),
  ];
  const userMap = new Map();
  if (userIds.length > 0) {
    const users = await User.find({ publicId: { $in: userIds } })
      .select('publicId username email role')
      .lean();
    users.forEach((u) => userMap.set(String(u.publicId), u));
  }

  const dashboardEntries = auditDocs.map((doc) => mapDashboardLog(doc, server, userMap, { isAdmin, viewerIsFullAdmin, viewerId }));
  const dashboardTimes = dashboardEntries
    .map((entry) => (entry.timestamp ? new Date(entry.timestamp).getTime() : NaN))
    .filter((ts) => !Number.isNaN(ts));

  const panelEntries = (panelResult?.data || [])
    .filter((entry) => !shouldDropDuplicatePanelEvent(entry, dashboardTimes))
    .map((entry) => {
      const rawProps = entry.properties && typeof entry.properties === 'object' ? entry.properties : {};
      const meta = {
        ...(isAdmin ? rawProps : pickSafeUserMeta(rawProps)),
        source: 'panel',
        serverId: server.publicId,
        serverName: server.name,
        targetName: server.name,
        ...(viewerIsFullAdmin && entry.actor?.email ? { actorEmail: entry.actor.email } : {}),
      };
      return {
        ...entry,
        action: entry.event,
        category: 'system_event',
        severity: 'INFO',
        resourceType: 'server',
        resourceId: server.publicId,
        actorType: entry.actor ? 'user' : 'system',
        actorUsername: entry.actor?.username || 'system',
        source: 'panel',
        ip: viewerIsFullAdmin ? (entry.ip || null) : null,
        userAgent: null,
        location: null,
        requestId: entry.id || null,
        properties: meta,
        meta,
        createdAt: entry.timestamp || null,
        actor: entry.actor
          ? { ...entry.actor, email: viewerIsFullAdmin ? entry.actor.email : null }
          : null,
      };
    });

  const merged = [...dashboardEntries, ...panelEntries].sort((a, b) => {
    const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
    const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
    return tb - ta;
  });

  const safePerPage = Math.min(Math.max(1, Number(perPage) || 25), 50);
  const total = merged.length;
  const totalPages = Math.max(1, Math.ceil(total / safePerPage));
  const safePage = Math.min(Math.max(1, Number(page) || 1), totalPages);
  const start = (safePage - 1) * safePerPage;

  return {
    data: merged.slice(start, start + safePerPage),
    meta: {
      total,
      page: safePage,
      perPage: safePerPage,
      totalPages,
    },
  };
}

module.exports = { getMergedServerActivity };
