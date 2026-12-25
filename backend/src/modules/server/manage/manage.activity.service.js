const AuditLog = require('../../../models/AuditLog');
const User = require('../../../models/User');
const { _flushAuditQueue } = require('../../../middleware/audit');
const clientApi = require('../../../services/pterodactylClient');

const DEDUP_WINDOW_MS = 15000;

function mapDashboardLog(log, server, userMap) {
  const user = log.actorId ? userMap.get(String(log.actorId)) : null;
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
    rawMeta.performedByStaff === true ||
    rawMeta.suspendedByAdmin === true ||
    (log.targetUserId && log.actorId && String(log.targetUserId) !== String(log.actorId))
  );
  const actorType = log.actorRole === 'system' ? 'system' : isStaffAction ? 'staff' : 'self';
  const meta = {
    ...rawMeta,
    source: 'dashboard',
    serverId: server.publicId,
    serverName,
    targetName: rawMeta.targetName || serverName,
  };
  const id = log.publicId || String(log._id);
  const createdAt = log.createdAt ? new Date(log.createdAt).toISOString() : null;

  return {
    id,
    action: log.action,
    event: log.action,
    category: log.category || 'user_activity',
    severity: log.severity || 'INFO',
    success: typeof log.success === 'boolean' ? log.success : undefined,
    method: log.method || null,
    path: log.path || null,
    statusCode: log.statusCode ?? null,
    durationMs: log.durationMs ?? null,
    sessionId: log.sessionId || null,
    resourceType: log.resourceType || 'server',
    resourceId: log.resourceId || server.publicId,
    targetUserId: log.targetUserId || null,
    actorId: log.actorId || null,
    actorRole: log.actorRole || user?.role || 'user',
    actorUsername: username,
    actorType,
    source: 'dashboard',
    ip: log.ip || null,
    userAgent: log.userAgent || null,
    location: log.location || null,
    isApi: false,
    requestId: log.requestId || id,
    properties: meta,
    meta,
    timestamp: createdAt,
    createdAt,
    actor: {
      username,
      email,
      role: log.actorRole || user?.role || 'user',
    },
  };
}

function shouldDropDuplicatePanelEvent(panelEntry, dashboardTimes) {
  if (!panelEntry.isApi || !panelEntry.timestamp) return false;
  const panelMs = new Date(panelEntry.timestamp).getTime();
  if (Number.isNaN(panelMs)) return false;
  return dashboardTimes.some((dashMs) => Math.abs(panelMs - dashMs) <= DEDUP_WINDOW_MS);
}

async function getMergedServerActivity({ server, identifier, isAdmin, page = 1, perPage = 25 }) {
  await _flushAuditQueue();

  const auditFilter = {
    resourceType: 'server',
    resourceId: server.publicId,
    ...(isAdmin ? {} : { action: { $not: /^admin\./ } }),
  };

  const [auditDocs, panelResult] = await Promise.all([
    AuditLog.find(auditFilter)
      .select('publicId actorId actorRole actorUsername action severity category requestId sessionId resourceType resourceId targetUserId meta ip userAgent location method path statusCode success durationMs createdAt')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean(),
    clientApi.getActivityLogs(identifier, { page: 1, perPage: 50 }),
  ]);

  const actorIds = [
    ...new Set(
      auditDocs
        .map((d) => d.actorId)
        .filter((id) => typeof id === 'string' && id.startsWith('usr_'))
    ),
  ];
  const userMap = new Map();
  if (actorIds.length > 0) {
    const users = await User.find({ publicId: { $in: actorIds } })
      .select('publicId username email role')
      .lean();
    users.forEach((u) => userMap.set(String(u.publicId), u));
  }

  const dashboardEntries = auditDocs.map((doc) => mapDashboardLog(doc, server, userMap));
  const dashboardTimes = dashboardEntries
    .map((entry) => (entry.timestamp ? new Date(entry.timestamp).getTime() : NaN))
    .filter((ts) => !Number.isNaN(ts));

  const panelEntries = (panelResult?.data || [])
    .filter((entry) => !shouldDropDuplicatePanelEvent(entry, dashboardTimes))
    .map((entry) => {
      const meta = {
        ...(entry.properties && typeof entry.properties === 'object' ? entry.properties : {}),
        source: 'panel',
        serverId: server.publicId,
        serverName: server.name,
        targetName: server.name,
        ...(entry.actor?.email ? { actorEmail: entry.actor.email } : {}),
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
        userAgent: null,
        location: null,
        requestId: entry.id || null,
        properties: meta,
        meta,
        createdAt: entry.timestamp || null,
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
