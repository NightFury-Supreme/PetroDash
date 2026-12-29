const AuditLog = require('../../../models/AuditLog');
const User = require('../../../models/User');
const Server = require('../../../models/Server');
const Ticket = require('../../../models/Ticket');
const { getCache, setCache } = require('../../../lib/redis');
const { formatPublicEntity, isValidPublicId } = require('../../../utils/publicId');
const { escapeRegex } = require('../../../utils/safeFields');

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

function buildLogCacheKey(parsedQuery) {
  const { page, pageSize, q, matchedActions, action, actorId, resourceType, requestId, severity, sortBy } = parsedQuery;
  const enc = (v) => encodeURIComponent(String(v || ''));
  const matchedKey = Array.isArray(matchedActions) ? matchedActions.join(',') : '';
  return `admin:logs:${page}:${pageSize}:${enc(q)}:${enc(matchedKey)}:${enc(action)}:${enc(actorId)}:${enc(resourceType)}:${enc(requestId)}:${enc(severity)}:${enc(sortBy || 'date_desc')}`;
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

async function getLogs(parsedQuery) {
  const { page, pageSize, q, matchedActions, action, actorId, resourceType, requestId, severity, sortBy } = parsedQuery;
  const sortByParam = sortBy || 'date_desc';
  const cacheKey = buildLogCacheKey(parsedQuery);
  const cached = await getCache(cacheKey);
  if (cached) return cached;

  const filterConditions = [];
  if (q && typeof q === 'string') {
    const escapedQ = escapeRegex(q);
    const qOrConditions = [
      { action: { $regex: escapedQ, $options: 'i' } },
      { resourceType: { $regex: escapedQ, $options: 'i' } },
      { requestId: { $regex: escapedQ, $options: 'i' } },
      { ip: { $regex: escapedQ, $options: 'i' } },
      { actorUsername: { $regex: escapedQ, $options: 'i' } },
    ];
    if (Array.isArray(matchedActions) && matchedActions.length > 0) qOrConditions.push({ action: { $in: matchedActions } });
    if (isValidPublicId(q)) qOrConditions.push({ publicId: q }, { resourceId: q }, { actorId: q }, { targetUserId: q });

    const [matchedUsers, matchedServers, matchedTickets] = await Promise.all([
      User.find({ $or: [{ username: { $regex: escapedQ, $options: 'i' } }, { email: { $regex: escapedQ, $options: 'i' } }, { publicId: q }] }).select('publicId').limit(100).lean(),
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
  filterConditions.push({ action: { $nin: EXCLUDED_NOISE_ACTIONS }, 'meta.audience': { $ne: 'user' } });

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
    return formatPublicEntity(copy, 'auditLog');
  });

  const totalPages = Math.ceil(total / limit) || 1;
  const result = { list: enrichedList, total, page, pageSize: limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 };
  await setCache(cacheKey, result, CACHE_TTL_SECONDS);
  return result;
}

module.exports = { getLogs };
