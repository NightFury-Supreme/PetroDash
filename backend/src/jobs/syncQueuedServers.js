const Server = require('../models/Server');
const User = require('../models/User');
const Egg = require('../models/Egg');
const Location = require('../models/Location');
const { getEggDetails, createPanelServer, getServerByExternalId, forceDeleteServer } = require('../services/pterodactyl');
const { publishEvent, acquireLock, releaseLock } = require('../lib/redis');
const { invalidateServerCaches } = require('../utils/serverCacheInvalidation');
const { sendMailTemplate } = require('../lib/mail');
const { writeAudit } = require('../middleware/audit');

const LOCK_KEY = 'job:sync_queued_servers';
const LOCK_TTL_MS = 180000;

async function syncQueuedServers() {
  const lockToken = await acquireLock(LOCK_KEY, LOCK_TTL_MS);
  if (!lockToken) return;

  try {
    const queuedServers = await Server.find({ status: 'queued' }).sort({ priority: -1, createdAt: 1 }).lean();
    if (queuedServers.length === 0) return;

    for (const candidate of queuedServers) {
      const server = await Server.findOneAndUpdate(
        { _id: candidate._id, status: 'queued' },
        { $set: { status: 'creating' } },
        { returnDocument: 'after' }
      );
      if (!server) continue;

      try {
        const [user, egg, location] = await Promise.all([
          User.findById(server.owner),
          Egg.findById(server.eggId),
          Location.findById(server.locationId),
        ]);

        if (!user || !egg || !location) {
          await writeAudit('system', 'server.queue_dropped', 'server', server.publicId, {
            serverName: server.name,
            reason: 'missing_reference',
            hasUser: Boolean(user),
            hasEgg: Boolean(egg),
            hasLocation: Boolean(location),
            category: 'system_event',
          });
          await server.deleteOne();
          continue;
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
        } catch (eggErr) {
          process.stderr.write(`[Job] getEggDetails failed for queued ${server.publicId}: ${eggErr.message}\n`);
          await Server.updateOne({ _id: server._id, status: 'creating', panelServerId: null }, { $set: { status: 'queued' } });
          continue;
        }

        const localEnv = Object.fromEntries((egg.env || []).map((v) => [v.key, v.value]));
        const environment = { ...pteroVariables, ...localEnv };
        const platform = location.platform || {};
        const locationNum = Number(platform.platformLocationId);

        const panelPayload = {
          external_id: server.publicId,
          name: server.name,
          user: user.pterodactylUserId,
          egg: egg.pterodactylEggId,
          docker_image: dockerImage,
          startup,
          environment,
          limits: {
            memory: server.limits.memoryMb,
            swap: Number(platform.swapMb ?? 0),
            disk: server.limits.diskMb,
            io: Number(platform.blockIoWeight ?? 500),
            cpu: server.limits.cpuPercent,
            ...(platform.cpuPinning ? { threads: String(platform.cpuPinning) } : {}),
          },
          feature_limits: {
            databases: server.limits.databases,
            allocations: server.limits.allocations,
            backups: server.limits.backups,
          },
          allocation: { default: 0 },
          deploy: {
            locations: [!Number.isNaN(locationNum) && locationNum > 0 ? locationNum : 1],
            dedicated_ip: false,
            port_range: [],
          },
          start_on_completion: true,
        };

        let panelServer = await getServerByExternalId(server.publicId);
        if (!panelServer) {
          panelServer = await createPanelServer(panelPayload);
        }
        if (!panelServer || !panelServer.id) {
          await Server.updateOne({ _id: server._id, status: 'creating', panelServerId: null }, { $set: { status: 'queued' } });
          continue;
        }

        const stillExists = await Server.findById(server._id);
        if (!stillExists) {
          await forceDeleteServer(panelServer.id).catch((pteroDeleteErr) => {
            process.stderr.write(`[Job] Failed to delete orphaned panel server ${panelServer.id}: ${pteroDeleteErr.message}\n`);
          });
          continue;
        }

        server.panelServerId = panelServer.id;
        server.identifier = panelServer.identifier || null;
        server.status = 'creating';
        await server.save();

        await invalidateServerCaches({
          userId: user.publicId,
          publicServerId: server.publicId,
          eggId: egg.publicId || null,
          locationId: location.publicId || null,
        });
        await publishEvent(`user:${user.publicId}:servers`, { type: 'SERVER_UPDATED', serverId: server.publicId });

        await writeAudit(user.publicId, 'server.create', 'server', server.publicId, {
          serverName: server.name,
          serverId: server.publicId,
          panelServerId: panelServer.id,
          identifier: panelServer.identifier || null,
          egg: egg.name,
          location: location.name,
          actorRole: user.role || 'user',
          actorUsername: user.username,
          status: 'creating',
        });

        try {
          const frontendUrl = (process.env.FRONTEND_URL || '').replace(/\/$/, '');
          await sendMailTemplate({
            to: user.email,
            templateKey: 'serverCreated',
            data: {
              username: user.username,
              serverName: server.name,
              serverId: panelServer.identifier || panelServer.id,
              cpu: server.limits.cpuPercent,
              ram: server.limits.memoryMb,
              disk: server.limits.diskMb,
              ports: server.limits.allocations,
              databases: server.limits.databases,
              eggHtml: egg.name,
              locationHtml: location.name,
              dashboardUrl: frontendUrl ? `${frontendUrl}/dashboard` : '/dashboard',
            },
          });
        } catch (mailErr) {
          process.stderr.write(`[Job] Failed to send queued server email: ${mailErr.message}\n`);
        }
      } catch (syncErr) {
        process.stderr.write(`[Job] syncQueuedServers item failed (${server.publicId}): ${syncErr.message}\n`);
        await Server.updateOne({ _id: server._id, status: 'creating', panelServerId: null }, { $set: { status: 'queued' } });
      }
    }
  } catch (jobErr) {
    process.stderr.write(`[Job] syncQueuedServers error: ${jobErr.message}\n`);
  } finally {
    await releaseLock(LOCK_KEY, lockToken);
  }
}

let syncInterval = null;

function startQueuedServersJob() {
  if (syncInterval) return;
  setTimeout(syncQueuedServers, 15000);
  syncInterval = setInterval(syncQueuedServers, 2 * 60 * 1000);
}

function stopQueuedServersJob() {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = null;
  }
}

module.exports = {
  syncQueuedServers,
  startQueuedServersJob,
  stopQueuedServersJob,
};
