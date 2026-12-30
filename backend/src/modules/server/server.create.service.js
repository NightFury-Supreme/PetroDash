const User = require('../../models/User');
const Egg = require('../../models/Egg');
const Location = require('../../models/Location');
const Server = require('../../models/Server');
const { calculateUserTotalResources } = require('../../utils/resourceCalculator');
const { getEggDetails, createPanelServer, getServerByExternalId } = require('../../services/pterodactyl');
const { acquireLock, releaseLock, publishEvent } = require('../../lib/redis');
const { invalidateServerCaches } = require('../../utils/serverCacheInvalidation');
const UserCreationService = require('../../services/userCreation');
const AppError = require('../../utils/AppError');
const { buildIdFilter, generatePublicId } = require('../../utils/publicId');
const CoinTransaction = require('../../models/CoinTransaction');
const { prepareHourlyCreate, refundFailedHourlyCreate } = require('../billing/billing.serverHooks');
const { writeBillingEventAudit } = require('../billing/billing.audit');
const { MS_PER_HOUR } = require('../billing/billing.renewal');
const { getBillingConfig } = require('../billing/billing.pricing');
const { getSettings } = require('../../lib/settings');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const { safeSendEmail } = require('../../lib/emailNotifications');
const {
  isQueueablePanelError,
  buildPanelPlatformLimits,
  compensateOrphanPanelServer,
  sendServerCreatedEmail,
} = require('./server.mutation.helpers');

class ServerCreateService {
  async createServer(userId, payload, reqHost = '') {
    const lockToken = await acquireLock(`user:${userId}:server`, 15000);
    if (!lockToken) {
      throw new AppError('Another server operation is in progress. Please wait a moment and try again.', 429, 'ERR_SERVER_LOCKED');
    }

    const lockTimeout = new Date(Date.now() - 30000);
    const user = await User.findOneAndUpdate(
      {
        ...buildIdFilter(userId),
        $or: [
          { serverLock: { $exists: false } },
          { serverLock: null },
          { serverLock: { $lt: lockTimeout } }
        ]
      },
      { $set: { serverLock: new Date() } },
      { returnDocument: 'after' }
    );

    if (!user) {
      await releaseLock(`user:${userId}:server`, lockToken);
      const exists = await User.findOne(buildIdFilter(userId)).lean();
      if (!exists) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
      throw new AppError('Another server operation is in progress. Please wait a moment and try again.', 429, 'ERR_SERVER_LOCKED');
    }

    try {
      if (!user.pterodactylUserId) {
        await UserCreationService.createPterodactylUser(user);
        if (!user.pterodactylUserId) {
          throw new AppError('The Pterodactyl panel is currently unreachable, so your account cannot be provisioned right now.', 503, 'ERR_PANEL_UNREACHABLE');
        }
      }

      const { name, eggId, locationId, limits } = payload;
      const [egg, location] = await Promise.all([
        Egg.findOne(buildIdFilter(eggId)).lean(),
        Location.findOne(buildIdFilter(locationId)).lean(),
      ]);
      if (!egg || !location) {
        throw AppError.badRequest('Invalid egg or location', 'ERR_INVALID_EGG_OR_LOCATION');
      }

      const locationServerCount = await Server.countDocuments({ locationId: location._id });
      const locationLimit = Number(location.serverLimit || 0);
      if (locationLimit > 0 && locationServerCount >= locationLimit) {
        throw AppError.badRequest('Selected location is currently full. Please choose a different location.', 'ERR_LOCATION_FULL', {
          violations: { locationId: 'Location has reached its server capacity' }
        });
      }

      const hourlyPrep = await prepareHourlyCreate({ user, name, limits, location, egg });
      let activePlans = [];
      if (!hourlyPrep) {
        const calc = await calculateUserTotalResources(user);
        const userLimits = calc.totalResources;
        activePlans = calc.activePlans;
        const planTokens = new Set([
          ...activePlans.map(p => p?.planId?.name).filter(Boolean),
          ...activePlans.map(p => p?.planId?.publicId).filter(Boolean),
        ]);
        if (Array.isArray(egg.allowedPlans) && egg.allowedPlans.length > 0 && !egg.allowedPlans.some(ap => planTokens.has(String(ap)))) {
          throw AppError.forbidden('Your plan does not allow this egg type', 'ERR_EGG_PLAN_RESTRICTED');
        }
        if (Array.isArray(location.allowedPlans) && location.allowedPlans.length > 0 && !location.allowedPlans.some(ap => planTokens.has(String(ap)))) {
          throw AppError.forbidden('Your plan does not allow this location', 'ERR_LOCATION_PLAN_RESTRICTED');
        }
        const existingServers = await Server.find({ owner: user._id }).select('limits').lean();
        const used = existingServers.reduce((acc, s) => {
          const l = s.limits || {};
          acc.diskMb += Number(l.diskMb || 0); acc.memoryMb += Number(l.memoryMb || 0);
          acc.cpuPercent += Number(l.cpuPercent || 0); acc.backups += Number(l.backups || 0);
          acc.databases += Number(l.databases || 0); acc.allocations += Number(l.allocations || 0);
          return acc;
        }, { diskMb: 0, memoryMb: 0, cpuPercent: 0, backups: 0, databases: 0, allocations: 0 });
        const remaining = {
          diskMb: Math.max(0, userLimits.diskMb - used.diskMb),
          memoryMb: Math.max(0, userLimits.memoryMb - used.memoryMb),
          cpuPercent: Math.max(0, userLimits.cpuPercent - used.cpuPercent),
          backups: Math.max(0, userLimits.backups - used.backups),
          databases: Math.max(0, userLimits.databases - used.databases),
          allocations: Math.max(0, userLimits.allocations - used.allocations),
          serverSlots: userLimits.serverSlots - existingServers.length,
        };
        const violations = {};
        if (remaining.serverSlots <= 0) violations.serverSlots = 'No server slots remaining';
        if (limits.diskMb > remaining.diskMb) violations.diskMb = `Exceeds remaining disk (${remaining.diskMb} MB available)`;
        if (limits.memoryMb > remaining.memoryMb) violations.memoryMb = `Exceeds remaining memory (${remaining.memoryMb} MB available)`;
        if (limits.cpuPercent > remaining.cpuPercent) violations.cpuPercent = `Exceeds remaining CPU (${remaining.cpuPercent}% available)`;
        if (limits.backups > remaining.backups) violations.backups = `Exceeds remaining backups (${remaining.backups} available)`;
        if (limits.databases > remaining.databases) violations.databases = `Exceeds remaining databases (${remaining.databases} available)`;
        if (limits.allocations > remaining.allocations) violations.allocations = `Exceeds remaining allocations (${remaining.allocations} available)`;
        if (Object.keys(violations).length > 0) {
          throw AppError.badRequest('Requested resources exceed your available limits', 'ERR_SERVER_LIMIT_EXCEEDED', { violations, remaining });
        }
      }

      let startup = '';
      let dockerImage = '';
      const pteroVariables = {};
      try {
        const ed = await getEggDetails(egg.pterodactylNestId, egg.pterodactylEggId);
        startup = ed?.startup || '';
        dockerImage = ed?.docker_image || ed?.dockerImage || '';
        if (ed?.relationships?.variables?.data) {
          for (const v of ed.relationships.variables.data) {
            pteroVariables[v.attributes.env_variable] = String(v.attributes.default_value || '');
          }
        }
      } catch (eggDetailsErr) {
        process.stderr.write(`[ServerCreate] Failed to fetch egg details for ${egg.pterodactylEggId}: ${eggDetailsErr?.message || eggDetailsErr}\n`);
      }

      const serverPublicId = generatePublicId('server');
      const localEnv = Object.fromEntries((egg.env || []).map(v => [v.key, v.value]));
      const environment = { ...pteroVariables, ...localEnv };
      const panelPayload = {
        external_id: serverPublicId,
        name,
        user: user.pterodactylUserId,
        egg: egg.pterodactylEggId,
        docker_image: dockerImage,
        startup,
        environment,
        limits: buildPanelPlatformLimits(limits, location),
        feature_limits: {
          databases: limits.databases,
          allocations: limits.allocations,
          backups: limits.backups,
        },
        allocation: { default: 0 },
        deploy: {
          locations: [
            !isNaN(Number(location.platform?.platformLocationId)) && Number(location.platform?.platformLocationId) > 0
              ? Number(location.platform.platformLocationId)
              : 1
          ],
          dedicated_ip: false,
          port_range: [],
        },
        start_on_completion: true,
      };

      let panelServer;
      let isQueued = false;
      try {
        panelServer = await createPanelServer(panelPayload);
      } catch (panelError) {
        if (!isQueueablePanelError(panelError)) {
          if (hourlyPrep) await refundFailedHourlyCreate(user._id, hourlyPrep, name, user.publicId);
          const detail = panelError?.response?.data?.errors?.[0]?.detail;
          safeSendEmail('serverCreationFailed', user.email, {
            username: user.username || 'User',
            serverName: name,
            reason: detail || 'Panel rejected server creation request',
          });
          throw AppError.badRequest(detail || 'Panel rejected server creation request', 'ERR_PANEL_CREATE_REJECTED');
        }
        const existingPanel = await getServerByExternalId(serverPublicId).catch((lookupErr) => {
          process.stderr.write(`[ServerCreate] External ID lookup failed for ${serverPublicId}: ${lookupErr?.message || lookupErr}\n`);
          return null;
        });
        if (existingPanel?.id) {
          panelServer = existingPanel;
        } else {
          process.stderr.write(`[ServerCreate] Queueing server creation due to panel error: ${panelError?.response?.status || panelError?.message || panelError}\n`);
          isQueued = true;
        }
      }

      if (!isQueued && !panelServer?.id) {
        if (hourlyPrep) await refundFailedHourlyCreate(user._id, hourlyPrep, name, user.publicId);
        safeSendEmail('serverCreationFailed', user.email, {
          username: user.username || 'User',
          serverName: name,
          reason: 'Panel returned an invalid server response',
        });
        throw new AppError('Panel returned an invalid server response', 502, 'ERR_PANEL_INVALID_RESPONSE');
      }

      const isPremium = activePlans && activePlans.length > 0;
      let initialRenewal = null;
      if (!hourlyPrep) {
        const billingCfg = getBillingConfig(await getSettings());
        if (billingCfg.renewal.enabled && !(billingCfg.renewal.exemptPremiumUsers && isPremium)) {
          const now = new Date();
          initialRenewal = {
            expiresAt: new Date(now.getTime() + billingCfg.renewal.intervalHours * MS_PER_HOUR),
            lastRenewedAt: now,
            totalCoinsRenewed: 0,
          };
        }
      }
      let created;
      try {
        created = await Server.create({
          publicId: serverPublicId,
          owner: user._id,
          panelServerId: panelServer?.id || null,
          identifier: panelServer?.identifier || null,
          name,
          eggId: egg._id,
          locationId: location._id,
          limits,
          priority: isPremium ? 1 : 0,
          status: isQueued ? 'queued' : 'creating',
          ...(hourlyPrep ? { billing: hourlyPrep.billingDoc } : {}),
          ...(initialRenewal ? { renewal: initialRenewal } : {}),
        });
      } catch (createErr) {
        process.stderr.write(`[ServerCreate] DB create failed for ${serverPublicId} (panelId=${panelServer?.id || 'none'}): ${createErr?.message || createErr}\n`);
        await compensateOrphanPanelServer(panelServer?.id);
        if (hourlyPrep) await refundFailedHourlyCreate(user._id, hourlyPrep, name, user.publicId);
        safeSendEmail('serverCreationFailed', user.email, {
          username: user.username || 'User',
          serverName: name,
          reason: 'Unexpected error while saving server record',
        });
        throw createErr;
      }

      if (hourlyPrep?.txId) {
        await CoinTransaction.updateOne({ _id: hourlyPrep.txId }, { $set: { serverId: created._id } }).catch((txErr) => {
          process.stderr.write(`[ServerCreate] Failed to link CoinTransaction ${hourlyPrep.txId}: ${txErr?.message || txErr}\n`);
        });
      }
      if (hourlyPrep) {
        if (hourlyPrep.charged > 0) {
          await writeBillingEventAudit({
            userPublicId: user.publicId,
            serverPublicId: created.publicId,
            serverName: name,
            action: 'server.billing.create_charge',
            charged: hourlyPrep.charged,
            hourlyRate: hourlyPrep.hourlyRate,
            balanceAfter: hourlyPrep.balanceAfter || 0,
            reason: 'initial_1min_start',
          }).catch((auditErr) => {
            process.stderr.write(`[ServerCreate] Failed to write create billing audit: ${auditErr?.message || auditErr}\n`);
          });
        }
        await invalidateUserCaches(userId);
      }

      if (!isQueued) {
        sendServerCreatedEmail(user, created, egg, location, panelServer, reqHost).catch((mailErr) => {
          process.stderr.write(`[ServerCreate] Failed to send serverCreated email for ${created.publicId}: ${mailErr?.message || mailErr}\n`);
        });
      }

      const publicServerId = created.publicId;
      await invalidateServerCaches({ userId, publicServerId, eggId: egg?.publicId || null, locationId: location?.publicId || null });
      await publishEvent(`user:${userId}:servers`, { type: 'SERVER_CREATED', serverId: publicServerId });

      return { created, panelServer, isQueued, user, egg, location };
    } finally {
      await User.updateOne(buildIdFilter(userId), { $set: { serverLock: null } });
      await releaseLock(`user:${userId}:server`, lockToken);
    }
  }
}

module.exports = new ServerCreateService();
