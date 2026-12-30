const AuditLog = require('../../../models/AuditLog');
const User = require('../../../models/User');
const Server = require('../../../models/Server');
const Ticket = require('../../../models/Ticket');
const { getCache, setCache } = require('../../../lib/redis');
const { getCacheVersion } = require('../../../utils/cacheVersion');
const { formatPublicEntity, isValidPublicId } = require('../../../utils/publicId');
const { escapeRegex } = require('../../../utils/safeFields');
const { isStaffOrAdmin } = require('../../../lib/roles');

const STAFF_HIDDEN_ACTION_REGEX = /^(admin\.(settings|update|earn|egg|location|gift|coupon|plan|shop|billing|subscription|payment)\.|admin\.user\.(2fa|oauth|delete)\b|admin\.server\.command\b|auth\.(2fa|password)\.)/;

const CACHE_TTL_SECONDS = 30;
const ALLOWED_SEVERITIES = new Set(['INFO', 'WARN', 'ERROR', 'CRITICAL', 'DEBUG', 'HIGH', 'LOW', 'MEDIUM']);
const EXCLUDED_NOISE_ACTIONS = [
  'earn.start',
  'earn.session.start',
  'earn.claim',
  'auth.oauth.discord.initiated',
  'auth.oauth.google.initiated',
  'auth.password.reset.requested',
  'auth.email.verify.resent',
  'auth.2fa.setup_initiated',
];

const ALLOWED_SORTS = new Set(['date_desc', 'newest', 'date_asc', 'oldest', 'action_asc', 'action_desc', 'type_asc']);

function hasUnboundedLogFilter(parsedQuery) {
  const page = Number(parsedQuery.page || 1);
  return Boolean(
    page > 20
    || (parsedQuery.q && String(parsedQuery.q).trim())
    || (parsedQuery.action && String(parsedQuery.action).trim())
    || (parsedQuery.actorId && String(parsedQuery.actorId).trim())
    || (parsedQuery.requestId && String(parsedQuery.requestId).trim())
    || (parsedQuery.resourceType && String(parsedQuery.resourceType).trim())
    || (Array.isArray(parsedQuery.matchedActions) && parsedQuery.matchedActions.length > 0)
  );
}

function buildLogCacheKey(parsedQuery, isAdmin, version) {
  const { page, pageSize, severity, sortBy } = parsedQuery;
  const upperSeverity = typeof severity === 'string' ? severity.toUpperCase() : '';
  const safeSeverity = ALLOWED_SEVERITIES.has(upperSeverity) ? upperSeverity : 'ALL';
  const safeSort = ALLOWED_SORTS.has(sortBy) ? sortBy : 'date_desc';
  return `admin:logs:v${version}:${isAdmin ? 'admin' : 'staff'}:${page}:${pageSize}:${safeSeverity}:${safeSort}`;
}

function getSortObj(sortByParam) {
  switch (sortByParam) {
    case 'date_asc':
    case 'oldest':
      return { createdAt: 1 };
    case 'action_asc':
      return { action: 1, createdAt: -1 };
    case 'action_desc':
      return { action: -1, createdAt: -1 };
    case 'type_asc':
      return { resourceType: 1, createdAt: -1 };
    case 'date_desc':
    case 'newest':
    default:
      return { createdAt: -1 };
  }
}

async function getLogs(parsedQuery, { isAdmin = true } = {}) {
  const { page, pageSize, q, matchedActions, action, actorId, resourceType, requestId, severity, sortBy } = parsedQuery;
  const sortByParam = sortBy || 'date_desc';
  const skipCache = hasUnboundedLogFilter(parsedQuery);
  const cacheKey = skipCache
    ? null
    : buildLogCacheKey(parsedQuery, isAdmin, await getCacheVersion('admin:logs'));
  const cached = cacheKey ? await getCache(cacheKey) : null;
  if (cached) return cached;

  const filterConditions = [];
  if (q && typeof q === 'string') {
    const escapedQ = escapeRegex(q);
    const qOrConditions = [
      { action: { $regex: escapedQ, $options: 'i' } },
      { resourceType: { $regex: escapedQ, $options: 'i' } },
      { requestId: { $regex: escapedQ, $options: 'i' } },
      ...(isAdmin ? [{ ip: { $regex: escapedQ, $options: 'i' } }] : []),
      { actorUsername: { $regex: escapedQ, $options: 'i' } },
    ];
    if (Array.isArray(matchedActions) && matchedActions.length > 0) qOrConditions.push({ action: { $in: matchedActions } });
    if (isValidPublicId(q)) qOrConditions.push({ publicId: q }, { resourceId: q }, { actorId: q }, { targetUserId: q });

    const [matchedUsers, matchedServers, matchedTickets] = await Promise.all([
      User.find({
        ...(isAdmin ? {} : { role: 'user' }),
        $or: [{ username: { $regex: escapedQ, $options: 'i' } }, { email: { $regex: escapedQ, $options: 'i' } }, { publicId: q }],
      }).select('publicId').limit(100).lean(),
      Server.find({ $or: [{ name: { $regex: escapedQ, $options: 'i' } }, { publicId: q }] }).select('publicId').limit(100).lean(),
      Ticket.find({ $or: [{ title: { $regex: escapedQ, $options: 'i' } }, { publicId: q }] }).select('publicId').limit(100).lean(),
    ]);

    if (matchedUsers.length > 0) {
      const userIds = matchedUsers.map((u) => u.publicId).filter(Boolean);
      qOrConditions.push({ actorId: { $in: userIds } }, { targetUserId: { $in: userIds } }, { resourceId: { $in: userIds } });
    }
    if (matchedServers.length > 0) qOrConditions.push({ resourceId: { $in: matchedServers.map((s) => s.publicId).filter(Boolean) } });
    if (matchedTickets.length > 0) qOrConditions.push({ resourceId: { $in: matchedTickets.map((t) => t.publicId).filter(Boolean) } });
    filterConditions.push({ $or: qOrConditions });
  }

  if (action && typeof action === 'string') filterConditions.push({ action: { $regex: escapeRegex(action), $options: 'i' } });
  if (actorId && typeof actorId === 'string') {
    if (actorId === 'system' || actorId.startsWith('usr_')) filterConditions.push({ actorId });
    else {
      const userDoc = await User.findOne({ username: actorId }).select('publicId').lean();
      filterConditions.push({ actorId: userDoc ? userDoc.publicId : actorId });
    }
  }
  if (resourceType && typeof resourceType === 'string') filterConditions.push({ resourceType: { $regex: escapeRegex(resourceType), $options: 'i' } });
  if (requestId && typeof requestId === 'string') filterConditions.push({ requestId });
  if (severity && typeof severity === 'string' && severity.toUpperCase() !== 'ALL') {
    const upper = severity.toUpperCase();
    if (ALLOWED_SEVERITIES.has(upper)) filterConditions.push({ severity: upper });
  }
  filterConditions.push({ action: { $nin: EXCLUDED_NOISE_ACTIONS }, audience: { $in: ['admin', 'both'] } });
  if (!isAdmin) {
    filterConditions.push({ action: { $not: STAFF_HIDDEN_ACTION_REGEX } });
    const privilegedUsers = await User.find({ role: { $ne: 'user' } }).select('publicId').lean();
    const privilegedIds = privilegedUsers.map((u) => u.publicId).filter(Boolean);
    if (privilegedIds.length > 0) {
      filterConditions.push({
        $nor: [
          { action: /^admin\./, targetUserId: { $in: privilegedIds } },
          { action: /^admin\./, resourceType: 'user', resourceId: { $in: privilegedIds } },
        ],
      });
    }
  }

  const query = filterConditions.length > 0 ? { $and: filterConditions } : {};
  const skip = (page - 1) * pageSize;
  const limit = pageSize;

  const [list, total] = await Promise.all([
    AuditLog.find(query)
      .select('publicId actorId actorRole actorUsername action severity category requestId sessionId resourceType resourceId targetUserId meta ip userAgent location method path statusCode success durationMs responsePreview createdAt')
      .sort(getSortObj(sortByParam))
      .skip(skip)
      .limit(limit)
      .lean()
      .exec(),
    AuditLog.countDocuments(query).exec(),
  ]);

  const userIdsToFetch = new Set();
  const serverIdsToFetch = new Set();
  const ticketIdsToFetch = new Set();
  const resolveTicketRef = (log) =>
    log.resourceType === 'ticket' && typeof log.resourceId === 'string' && log.resourceId.startsWith('usr_') && typeof log.meta?.ticketId === 'string' && log.meta.ticketId
      ? log.meta.ticketId
      : log.resourceId;

  list.forEach((log) => {
    if (log.actorId) userIdsToFetch.add(String(log.actorId));
    if (log.targetUserId) userIdsToFetch.add(String(log.targetUserId));
    if (log.resourceType === 'user' && log.resourceId) userIdsToFetch.add(String(log.resourceId));
    if (log.resourceType === 'server' && log.resourceId) serverIdsToFetch.add(String(log.resourceId));
    if (log.resourceType === 'ticket' && log.resourceId) ticketIdsToFetch.add(String(resolveTicketRef(log)));
  });

  const [users, servers, tickets] = await Promise.all([
    userIdsToFetch.size ? User.find({ publicId: { $in: [...userIdsToFetch] } }).select('username role publicId').lean() : [],
    serverIdsToFetch.size ? Server.find({ publicId: { $in: [...serverIdsToFetch] } }).select('name publicId').lean() : [],
    ticketIdsToFetch.size ? Ticket.find({ publicId: { $in: [...ticketIdsToFetch] } }).select('title publicId').lean() : [],
  ]);

  const userMap = Object.fromEntries(users.filter((u) => u.publicId).map((u) => [u.publicId, { name: u.username, role: u.role, publicId: u.publicId }]));
  const serverMap = Object.fromEntries(servers.filter((s) => s.publicId).map((s) => [s.publicId, { name: s.name, publicId: s.publicId }]));
  const ticketMap = Object.fromEntries(tickets.filter((t) => t.publicId).map((t) => [t.publicId, { title: t.title, publicId: t.publicId }]));

  const enrichedList = list.map((log) => {
    const copy = { ...log, meta: log.meta ? { ...log.meta } : {} };
    const actorUser = userMap[String(copy.actorId)];
    if (actorUser) {
      copy.actorUsername = actorUser.name;
      copy.actorId = actorUser.publicId;
    } else if (!copy.actorUsername) {
      copy.actorUsername = String(copy.actorId || 'system');
    }
    if (copy.resourceType === 'user' && copy.resourceId && userMap[String(copy.resourceId)]) {
      copy.meta.targetName = userMap[String(copy.resourceId)].name;
      copy.resourceId = userMap[String(copy.resourceId)].publicId;
      if (userMap[String(copy.resourceId)].role) copy.meta.targetRole = userMap[String(copy.resourceId)].role;
    } else if (copy.targetUserId && userMap[String(copy.targetUserId)] && !copy.meta.targetName && copy.resourceType !== 'ticket' && copy.resourceType !== 'server') {
      copy.meta.targetName = userMap[String(copy.targetUserId)].name;
      copy.targetUserId = userMap[String(copy.targetUserId)].publicId;
      if (userMap[String(copy.targetUserId)].role) copy.meta.targetRole = userMap[String(copy.targetUserId)].role;
    }
    if (copy.resourceType === 'server' && copy.resourceId && serverMap[String(copy.resourceId)]) {
      copy.meta.targetName = serverMap[String(copy.resourceId)].name;
      copy.meta.serverName = copy.meta.serverName || serverMap[String(copy.resourceId)].name;
      copy.meta.serverId = serverMap[String(copy.resourceId)].publicId;
      copy.resourceId = serverMap[String(copy.resourceId)].publicId;
    }
    if (copy.targetUserId && userMap[String(copy.targetUserId)]) copy.meta.targetUsername = copy.meta.targetUsername || userMap[String(copy.targetUserId)].name;
    const ticketRef = copy.resourceType === 'ticket' ? resolveTicketRef(copy) : null;
    if (copy.resourceType === 'ticket' && ticketRef && ticketMap[String(ticketRef)]) {
      copy.meta.targetName = ticketMap[String(ticketRef)].title;
      copy.resourceId = ticketMap[String(ticketRef)].publicId;
    }
    let clientIp = copy.ip;
    if (clientIp === '::1' || clientIp === '::ffff:127.0.0.1') clientIp = '127.0.0.1';
    else if (typeof clientIp === 'string' && clientIp.startsWith('::ffff:')) clientIp = clientIp.substring(7);
    copy.ip = clientIp;
    copy.location = copy.location || copy.meta?.location || null;
    if (!isAdmin) {
      copy.responsePreview = null;
      if (isStaffOrAdmin(copy.actorRole)) {
        copy.ip = null;
        copy.userAgent = null;
        copy.location = null;
        copy.sessionId = null;
      }
    }
    return formatPublicEntity(copy, 'auditLog');
  });

  const totalPages = Math.ceil(total / limit) || 1;
  const result = { list: enrichedList, total, page, pageSize: limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 };
  if (cacheKey) await setCache(cacheKey, result, CACHE_TTL_SECONDS);
  return result;
}

module.exports = { getLogs };
