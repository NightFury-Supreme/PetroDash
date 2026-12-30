const Server = require('../../../models/Server');
const Location = require('../../../models/Location');
const Egg = require('../../../models/Egg');
const { getCache, getOrSetCache, getCacheMany } = require('../../../lib/redis');
const { getCacheVersion } = require('../../../utils/cacheVersion');
const { getServer } = require('../../../services/pterodactyl');
const { isClientApiConfigured } = require('../../../services/pterodactylClient');
const { reconcileServerWithPanel, handlePanelServerDeleted } = require('../../../utils/serverReconciler');
const AppError = require('../../../utils/AppError');
const { buildServerSearchClauses, buildServerSort } = require('./servers.admin.query.helpers');
const { buildIdFilter, formatPublicEntity, isValidPublicId } = require('../../../utils/publicId');
const { toSafeString } = require('../../../utils/safeFields');
const { assertStaffCanManageTarget } = require('../../../lib/roles');
const avatarService = require('../../../services/avatarService');
const { attachPowerStates } = require('../../server/server.powerState');
const { getSettings } = require('../../../lib/settings');
const { getBillingConfig } = require('../../billing/billing.pricing');
const { formatServerBilling } = require('../../billing/billing.serverHooks');
const { formatServerRenewal, getPremiumOwnerIds } = require('../../billing/billing.renewal');

async function resolveFilterObjectId(Model, idValue, entityType) {
  const cleanId = toSafeString(idValue).trim();
  if (!cleanId || cleanId === 'all') return { skip: false, id: null };
  if (!isValidPublicId(cleanId, entityType)) return { skip: true, id: null };
  const doc = await Model.findOne(buildIdFilter(cleanId)).select('_id').lean();
  return doc ? { skip: false, id: doc._id } : { skip: true, id: null };
}

const listServers = async (query = {}) => {
  const paginate = String(query.paginate || '').toLowerCase() === 'true';
  const page = Math.max(1, parseInt(String(query.page || '1'), 10) || 1);
  const pageSize = Math.max(1, Math.min(100, parseInt(String(query.pageSize || '10'), 10) || 10));

  const baseQuery = {};

  if (query.search) {
    const orClauses = await buildServerSearchClauses(toSafeString(query.search));
    if (orClauses) baseQuery.$or = orClauses;
  }

  const [locFilter, eggFilter] = await Promise.all([
    resolveFilterObjectId(Location, query.locationId, 'location'),
    resolveFilterObjectId(Egg, query.eggId, 'egg'),
  ]);
  if (locFilter.skip || eggFilter.skip) {
    return paginate ? { data: [], meta: { total: 0, page, pageSize } } : [];
  }
  if (locFilter.id) baseQuery.locationId = locFilter.id;
  if (eggFilter.id) baseQuery.eggId = eggFilter.id;

  const statusStr = toSafeString(query.status).trim();
  if (statusStr && statusStr !== 'all') {
    if (statusStr.includes(',')) {
      const statuses = statusStr.split(',').map((s) => s.trim()).filter(Boolean);
      baseQuery.status = { $in: statuses };
    } else {
      baseQuery.status = { $eq: statusStr };
    }
  } else {
    baseQuery.status = { $nin: ['queued', 'error'] };
  }

  const skipCache = !!query.search || !!query.locationId || !!query.eggId || !!query.status || !!query.sort;
  const cacheKey = skipCache ? '' : `api:admin:servers:v${await getCacheVersion('api:admin:servers')}:p${page}:s${pageSize}`;

  const fetchServers = async () => {
    const sortObj = buildServerSort(query.sort, false);

    let q = Server.find(baseQuery)
      .populate('owner', 'username email profilePicture oauthProviders publicId role')
      .populate('eggId', 'name icon publicId')
      .populate('locationId', 'name flag publicId')
      .sort(sortObj);

    if (paginate) q = q.skip((page - 1) * pageSize).limit(pageSize);

    const [servers, total] = await Promise.all([
      q.lean(),
      paginate ? Server.countDocuments(baseQuery) : Promise.resolve(0),
    ]);

    if (!servers || servers.length === 0) {
      return paginate ? { data: [], meta: { total: 0, page, pageSize } } : [];
    }

    const base = (process.env.PTERO_BASE_URL || '').replace(/\/$/, '');
    const [panelPingData, settings] = await Promise.all([
      getCache('ping:panel'),
      getSettings(),
    ]);
    const billingConfig = getBillingConfig(settings);
    const premiumOwnerIds = await getPremiumOwnerIds(servers.map((s) => s.owner?._id).filter(Boolean));
    const isPanelDown = Boolean(panelPingData && panelPingData.ping === -1);

    const uniqueLocationIds = [...new Set(servers.map((s) => s.locationId?.publicId).filter(Boolean))];
    const locationPingStatus = {};

    if (uniqueLocationIds.length > 0) {
      const nodePings = await getCacheMany(uniqueLocationIds.map((locId) => `ping:${locId}`));
      uniqueLocationIds.forEach((locId, idx) => {
        const nodePing = nodePings[idx];
        locationPingStatus[locId] = Boolean(nodePing && nodePing.ping === -1);
      });
    }

    const enriched = await attachPowerStates(servers.map((server) => {
      const isNodeDown = Boolean(server.locationId?.publicId && locationPingStatus[server.locationId.publicId]);
      const isUnreachable = isPanelDown || isNodeDown;
      const owner = server.owner ? formatPublicEntity(server.owner, 'user') : null;
      if (owner) owner.profilePicture = avatarService.resolveAvatar(server.owner);
      return {
        id: server.publicId, name: server.name, status: server.status || 'unknown', userId: owner,
        egg: server.eggId ? formatPublicEntity(server.eggId, 'egg') : null,
        location: server.locationId ? formatPublicEntity(server.locationId, 'location') : null,
        limits: server.limits, createdAt: server.createdAt, identifier: server.identifier,
        clientUrl: server.identifier ? `${base}/server/${server.identifier}` : `${base}`,
        hasIdentifier: Boolean(server.identifier), clientApiEnabled: isClientApiConfigured(),
        suspended: server.status === 'suspended' || server.suspended === true,
        suspendedUntil: server.suspendedUntil || null, suspensionReason: server.suspensionReason || null,
        unreachable: isUnreachable,
        billing: formatServerBilling(server),
        renewal: formatServerRenewal(server, billingConfig, premiumOwnerIds.has(String(server.owner?._id || ''))),
      };
    }));

    return paginate ? { data: enriched, meta: { total, page, pageSize } } : enriched;
  };

  if (!skipCache) {
    return getOrSetCache(cacheKey, fetchServers, 10);
  }
  return fetchServers();
};

const listQueuedServers = async (query = {}) => {
  const paginate = String(query.paginate || '').toLowerCase() === 'true';
  const page = Math.max(1, parseInt(String(query.page || '1'), 10) || 1);
  const pageSize = Math.max(1, Math.min(100, parseInt(String(query.pageSize || '10'), 10) || 10));

  const baseQuery = { status: { $in: ['queued', 'error'] } };

  if (query.search) {
    const orClauses = await buildServerSearchClauses(toSafeString(query.search));
    if (orClauses) baseQuery.$or = orClauses;
  }

  const [locFilter, eggFilter] = await Promise.all([
    resolveFilterObjectId(Location, query.locationId, 'location'),
    resolveFilterObjectId(Egg, query.eggId, 'egg'),
  ]);
  if (locFilter.skip || eggFilter.skip) {
    return paginate
      ? { data: [], meta: { total: 0, page, pageSize, totalPages: 1 } }
      : [];
  }
  if (locFilter.id) baseQuery.locationId = locFilter.id;
  if (eggFilter.id) baseQuery.eggId = eggFilter.id;

  const total = await Server.countDocuments(baseQuery);

  const sortObj = buildServerSort(query.sort, true);

  let q = Server.find(baseQuery)
    .sort(sortObj)
    .populate('owner', 'username email profilePicture oauthProviders publicId')
    .populate('eggId', 'name icon publicId')
    .populate('locationId', 'name flag publicId')
    .lean();

  if (paginate) {
    q = q.skip((page - 1) * pageSize).limit(pageSize);
  }

  const servers = await q.exec();

  const transformedServers = servers.map((server) => {
    const pubId = server.publicId;
    return {
      id: pubId,
      name: server.name,
      status: server.status,
      priority: server.priority || 0,
      userId: server.owner ? {
        id: server.owner.publicId,
        username: server.owner.username,
        email: server.owner.email,
        profilePicture: avatarService.resolveAvatar(server.owner),
        oauthProviders: server.owner.oauthProviders,
      } : null,
      egg: server.eggId ? {
        id: server.eggId.publicId,
        name: server.eggId.name,
        icon: server.eggId.icon,
      } : null,
      location: server.locationId ? {
        id: server.locationId.publicId,
        name: server.locationId.name,
        flag: server.locationId.flag,
      } : null,
      limits: server.limits || {
        diskMb: 0, memoryMb: 0, cpuPercent: 0, backups: 0, databases: 0, allocations: 0,
      },
      createdAt: server.createdAt,
      suspended: server.suspended || false,
    };
  });

  if (paginate) {
    return {
      data: transformedServers,
      meta: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize) || 1,
      },
    };
  }

  return transformedServers;
};

const getServerDetails = async (id, req = null) => {
  const server = await Server.findOne(buildIdFilter(id))
    .populate('owner', 'username email profilePicture oauthProviders publicId pterodactylUserId role')
    .populate('eggId', 'name icon publicId pterodactylEggId')
    .populate('locationId', 'name flag publicId platform')
    .lean();

  if (!server) {
    throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
  }
  if (req?.user) {
    assertStaffCanManageTarget(req, server.owner);
  }

  const pubId = server.publicId;
  const cacheKey = `api:admin:server:${pubId}`;

  return getOrSetCache(cacheKey, async () => {
    let unreachable = false;
    let identifier = null;
    let uuid = null;
    try {
      if (server.panelServerId) {
        const panelResponse = await getServer(server.panelServerId);
        const panel = panelResponse?.attributes;
        if (panel) {
          await reconcileServerWithPanel(server, panel);
        }
        identifier = panel?.identifier || server.identifier || null;
        uuid = panel?.uuid || null;
      }
    } catch (panelError) {
      if (panelError?.response?.status === 404) {
        await handlePanelServerDeleted(server);
        throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
      }
      unreachable = true;
    }

    const base = (process.env.PTERO_BASE_URL || '').replace(/\/$/, '');
    const settings = await getSettings();
    const billingConfig = getBillingConfig(settings);
    const premiumOwnerIds = server.owner?._id ? await getPremiumOwnerIds([server.owner._id]) : new Set();
    const suspended = Boolean(server.status === 'suspended' || server.suspended === true);
    const [withPower] = await attachPowerStates([{ id: pubId, identifier: identifier || server.identifier, status: server.status, suspended, unreachable }]);
    return {
      id: pubId,
      name: server.name,
      status: server.status,
      powerState: withPower?.powerState || null,
      userId: server.owner ? formatPublicEntity(server.owner, 'user') : null,
      egg: server.eggId ? formatPublicEntity(server.eggId, 'egg') : null,
      location: server.locationId ? formatPublicEntity(server.locationId, 'location') : null,
      limits: server.limits,
      createdAt: server.createdAt,
      unreachable,
      suspended,
      suspendedUntil: server.suspendedUntil || null,
      suspensionReason: server.suspensionReason || null,
      identifier,
      hasIdentifier: Boolean(identifier),
      clientApiEnabled: isClientApiConfigured(),
      uuid,
      clientUrl: identifier ? `${base}/server/${identifier}` : `${base}`,
      panelUrl: base,
      billing: formatServerBilling(server),
      renewal: formatServerRenewal(server, billingConfig, premiumOwnerIds.has(String(server.owner?._id || ''))),
    };
  }, 30);
};

module.exports = {
  listServers,
  listQueuedServers,
  getServerDetails,
};
