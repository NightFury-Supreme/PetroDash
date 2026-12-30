const Server = require('../../models/Server');
const User = require('../../models/User');
const { getCache, getCacheMany, setCache, getOrSetCache, acquireLock } = require('../../lib/redis');
const { getCacheVersions } = require('../../utils/cacheVersion');
const { getServer: getPanelServer } = require('../../services/pterodactyl');
const { isClientApiConfigured } = require('../../services/pterodactylClient');
const { reconcileServerWithPanel, handlePanelServerDeleted } = require('../../utils/serverReconciler');
const AppError = require('../../utils/AppError');
const { buildIdFilter } = require('../../utils/publicId');
const { normalizeEmail, OWNER_PERMISSIONS, resolveUserServerAccess } = require('./server.permissions');
const { getCachedPowerStatesMap } = require('./server.powerState');
const { computeQueuePositions } = require('./server.queuePosition');
const { formatServerBilling } = require('../billing/billing.serverHooks');
const { getSettings } = require('../../lib/settings');
const { getBillingConfig } = require('../billing/billing.pricing');
const { getPremiumOwnerIds, hasActivePremiumPlan, formatServerRenewal } = require('../billing/billing.renewal');

const LIST_CACHE_TTL_SECONDS = 10;
const DETAIL_CACHE_TTL_SECONDS = 10;
const RECONCILE_COOLDOWN_MS = 60000;
const TRANSIENT_RECONCILE_COOLDOWN_MS = 5000;
const PANEL_NEGATIVE_TTL_SECONDS = 8;
const SERVER_LIST_SELECT = 'owner subuserEmails name status priority createdAt limits eggId locationId publicId panelServerId identifier billing renewal suspensionReason';

class ServerService {
  async getUsage(userId) {
    const cacheKey = `server:usage:${userId}`;
    return getOrSetCache(cacheKey, async () => {
      const user = await User.findOne(buildIdFilter(userId)).select('_id').lean();
      if (!user) {
        return { diskMb: 0, memoryMb: 0, cpuPercent: 0, backups: 0, databases: 0, allocations: 0, servers: 0 };
      }
      const result = await Server.aggregate([
        { $match: { owner: user._id } },
        {
          $group: {
            _id: null,
            diskMb: { $sum: '$limits.diskMb' },
            memoryMb: { $sum: '$limits.memoryMb' },
            cpuPercent: { $sum: '$limits.cpuPercent' },
            backups: { $sum: '$limits.backups' },
            databases: { $sum: '$limits.databases' },
            allocations: { $sum: '$limits.allocations' },
            servers: { $sum: 1 },
          },
        },
      ]);
      const { _id, ...usage } = result[0] || {
        diskMb: 0, memoryMb: 0, cpuPercent: 0, backups: 0, databases: 0, allocations: 0, servers: 0,
      };
      return usage;
    }, 60);
  }

  async listServers(userId, paginate, page, pageSize) {
    const [globalVer, userVer] = await getCacheVersions(['api:servers:global', `api:servers:${userId}`]);
    const cacheKey = `api:servers:${userId}:v${globalVer}:${userVer}:${paginate}:${page}:${pageSize}`;
    return getOrSetCache(cacheKey, async () => {
      const emptyRes = paginate ? { data: [], meta: { total: 0, page, pageSize } } : [];
      const user = await User.findOne(buildIdFilter(userId)).select('_id publicId email').lean();
      if (!user) return emptyRes;

      const ownerId = user._id;
      const userEmail = normalizeEmail(user.email);
      const hasSubuserDocs = userEmail ? Boolean(await Server.exists({ subuserEmails: userEmail })) : false;

      let total = 0;
      let list = [];
      const accessById = new Map();

      if (!hasSubuserDocs) {
        const ownerQuery = { owner: ownerId };
        let dbQuery = Server.find(ownerQuery)
          .select(SERVER_LIST_SELECT)
          .sort({ createdAt: -1 })
          .populate('eggId', 'name icon publicId hourlyRate')
          .populate('locationId', 'name flag publicId hourlyRate');
        if (paginate) {
          dbQuery = dbQuery.skip((page - 1) * pageSize).limit(pageSize);
          [list, total] = await Promise.all([dbQuery.lean(), Server.countDocuments(ownerQuery)]);
        } else {
          list = await dbQuery.lean();
          total = list.length;
        }
        for (const srv of list) {
          accessById.set(String(srv._id), { role: 'owner', permissions: OWNER_PERMISSIONS });
        }
      } else {
        const rawList = await Server.find({ $or: [{ owner: ownerId }, { subuserEmails: userEmail }] })
          .select(SERVER_LIST_SELECT)
          .sort({ createdAt: -1 })
          .populate('eggId', 'name icon publicId hourlyRate')
          .populate('locationId', 'name flag publicId hourlyRate')
          .lean();
        const verifiedEntries = [];
        for (const entry of (rawList || [])) {
          const access = await resolveUserServerAccess(user, entry, { syncEmails: false });
          if (access) verifiedEntries.push({ server: entry, access });
        }
        total = verifiedEntries.length;
        const sliced = paginate
          ? verifiedEntries.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize)
          : verifiedEntries;
        list = sliced.map((item) => item.server);
        for (const item of sliced) {
          accessById.set(String(item.server._id), item.access);
        }
      }

      if (list.length === 0) {
        return paginate ? { data: [], meta: { total, page, pageSize } } : [];
      }

      const base = (process.env.PTERO_BASE_URL || '').replace(/\/$/, '');
      const uniqueLocIds = [...new Set(list.map((s) => s.locationId?.publicId).filter(Boolean))];
      const pingKeys = ['ping:panel', ...uniqueLocIds.map((id) => `ping:${id}`)];
      const [pings, queuePositions, settings] = await Promise.all([
        getCacheMany(pingKeys),
        computeQueuePositions(list),
        getSettings(),
      ]);
      const isPanelDown = Boolean(pings[0] && pings[0].ping === -1);
      const locationDownMap = new Map();
      uniqueLocIds.forEach((locId, idx) => {
        const p = pings[idx + 1];
        locationDownMap.set(locId, Boolean(p && p.ping === -1));
      });

      const billingConfig = getBillingConfig(settings);
      const needPremium = billingConfig.mode === 'classic' && billingConfig.renewal.enabled && billingConfig.renewal.exemptPremiumUsers;
      const powerInputs = list.map((s) => {
        const locPubId = s.locationId?.publicId;
        const isNodeDown = locPubId ? Boolean(locationDownMap.get(locPubId)) : false;
        return {
          publicId: s.publicId,
          identifier: s.identifier,
          status: s.status,
          suspended: s.status === 'suspended',
          unreachable: isPanelDown || isNodeDown,
        };
      });
      const [premiumOwnerIds, powerMap] = await Promise.all([
        needPremium ? getPremiumOwnerIds(list.map((s) => s.owner)) : Promise.resolve(new Set()),
        getCachedPowerStatesMap(powerInputs),
      ]);

      const enriched = list.map((s) => {
        const status = s.status || 'unknown';
        const suspended = status === 'suspended';
        const locPubId = s.locationId?.publicId;
        const isNodeDown = locPubId ? Boolean(locationDownMap.get(locPubId)) : false;
        const publicId = s.publicId;
        const access = accessById.get(String(s._id)) || { role: 'owner', permissions: OWNER_PERMISSIONS };
        return {
          id: publicId,
          name: s.name || 'Unnamed Server',
          status,
          queuePosition: status === 'queued' ? (queuePositions.get(String(s._id)) || 1) : null,
          limits: {
            diskMb: Number(s.limits?.diskMb || 0),
            memoryMb: Number(s.limits?.memoryMb || 0),
            cpuPercent: Number(s.limits?.cpuPercent || 0),
            backups: Number(s.limits?.backups || 0),
            databases: Number(s.limits?.databases || 0),
            allocations: Number(s.limits?.allocations || 0),
          },
          eggName: s.eggId?.name || 'Unknown',
          eggIcon: s.eggId?.icon || undefined,
          location: s.locationId?.name || 'Unknown',
          locationFlag: s.locationId?.flag || undefined,
          clientUrl: s.identifier ? `${base}/server/${s.identifier}` : base,
          hasIdentifier: Boolean(s.identifier),
          clientApiEnabled: isClientApiConfigured(),
          createdAt: s.createdAt || new Date(),
          suspended,
          unreachable: isPanelDown || isNodeDown,
          powerState: powerMap.get(publicId) || null,
          isShared: access.role === 'subuser',
          accessRole: access.role,
          permissions: access.permissions,
          suspensionReason: s.suspensionReason || null,
          billing: formatServerBilling(s),
          renewal: formatServerRenewal(s, billingConfig, premiumOwnerIds.has(String(s.owner))),
        };
      });

      return paginate ? { data: enriched, meta: { total, page, pageSize } } : enriched;
    }, LIST_CACHE_TTL_SECONDS);
  }

  async getServer(userId, serverId) {
    const [globalVer, userVer, serverVer] = await getCacheVersions([
      'api:servers:global',
      `api:servers:${userId}`,
      `server:detail:${serverId}`,
    ]);
    const cacheKey = `server:detail:${userId}:${serverId}:v${globalVer}:${userVer}:${serverVer}`;
    return getOrSetCache(cacheKey, async () => {
      const user = await User.findOne(buildIdFilter(userId)).select('_id publicId email').lean();
      if (!user) throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');

      const server = await Server.findOne(buildIdFilter(serverId))
        .populate('owner', 'publicId pterodactylUserId username email')
        .populate('eggId', 'name icon publicId pterodactylEggId hourlyRate')
        .populate('locationId', 'name flag publicId platform hourlyRate')
        .lean();
      if (!server) throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');

      const access = await resolveUserServerAccess(user, server, { syncEmails: false });
      if (!access) throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');

      let unreachable = false;
      if (server.panelServerId) {
        const negKey = `server:panel:neg:${server.panelServerId}`;
        const isNegCached = Boolean(await getCache(negKey));
        if (isNegCached) {
          unreachable = true;
        } else {
          const isTransientStatus = server.status === 'creating' || server.status === 'reinstalling';
          const cooldownMs = isTransientStatus ? TRANSIENT_RECONCILE_COOLDOWN_MS : RECONCILE_COOLDOWN_MS;
          const canReconcile = Boolean(await acquireLock(`server:reconcile:cd:${server.publicId}`, cooldownMs));
          if (canReconcile) {
            try {
              const panelResponse = await getPanelServer(server.panelServerId);
              const panel = panelResponse?.attributes;
              if (panel) {
                await reconcileServerWithPanel(server, panel);
              }
            } catch (panelError) {
              if (panelError?.response?.status === 404) {
                await handlePanelServerDeleted(server);
                throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
              }
              unreachable = true;
              await setCache(negKey, true, PANEL_NEGATIVE_TTL_SECONDS).catch((cacheErr) => {
                process.stderr.write(`[ServerService] Negative panel cache failed: ${cacheErr?.message || cacheErr}\n`);
              });
            }
          }
        }
        if (unreachable && server.status !== 'suspended' && !server.suspended && server.status !== 'reinstalling') {
          server.status = 'unreachable';
        }
      }

      const suspended = Boolean(server.status === 'suspended' || server.suspended === true);
      const { _id: _dbId, __v: _version, publicId, eggId, locationId, owner: _owner, subuserEmails: _se, panelServerId: _psi, identifier: _ident, ...serverData } = server;
      const base = (process.env.PTERO_BASE_URL || '').replace(/\/$/, '');
      const [powerMap, settings] = await Promise.all([
        !suspended && !unreachable && server.status === 'active'
          ? getCachedPowerStatesMap([{ publicId, identifier: server.identifier, status: server.status, suspended, unreachable }])
          : Promise.resolve(new Map()),
        getSettings(),
      ]);
      const billingConfig = getBillingConfig(settings);
      const isOwnerPremium = billingConfig.mode === 'classic' && billingConfig.renewal.enabled && billingConfig.renewal.exemptPremiumUsers
        ? await hasActivePremiumPlan(server.owner?._id || server.owner)
        : false;

      return {
        ...serverData,
        id: publicId,
        clientUrl: server.identifier ? `${base}/server/${server.identifier}` : base,
        hasIdentifier: Boolean(server.identifier),
        clientApiEnabled: isClientApiConfigured(),
        unreachable,
        suspended,
        powerState: powerMap.get(publicId) || null,
        error: unreachable ? 'ERR_PANEL_UNREACHABLE' : undefined,
        eggName: eggId?.name,
        eggIcon: eggId?.icon,
        location: locationId?.name,
        locationFlag: locationId?.flag,
        isShared: access.role === 'subuser',
        accessRole: access.role,
        permissions: access.permissions,
        billing: formatServerBilling(server),
        renewal: formatServerRenewal(server, billingConfig, isOwnerPremium),
      };
    }, DETAIL_CACHE_TTL_SECONDS);
  }
}

module.exports = new ServerService();
