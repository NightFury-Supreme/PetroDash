const Server = require('../../../models/Server');
const clientApi = require('../../../services/pterodactylClient');
const { getServer: getPanelServer } = require('../../../services/pterodactyl');
const { publishEvent } = require('../../../lib/redis');
const { invalidateServerCaches } = require('../../../utils/serverCacheInvalidation');
const AppError = require('../../../utils/AppError');
const { mapClientApiError, resolveManagedServer, findAccessibleServer, findServerById } = require('../server.runtime.helpers');
const { getServerMaxUploadBytes } = require('./manage.uploadLimit');
const { getMergedServerActivity } = require('./manage.activity.service');
const { hasPermission } = require('../server.permissions');
const { formatServerBilling } = require('../../billing/billing.serverHooks');
const { getSettings } = require('../../../lib/settings');
const { getBillingConfig } = require('../../billing/billing.pricing');
const { hasActivePremiumPlan, formatServerRenewal } = require('../../billing/billing.renewal');
const { safeSendEmail, buildActionUrl } = require('../../../lib/emailNotifications');

async function buildNonReadyStatusError(server, status) {
  const baseDetails = {
    serverId: server.publicId,
    name: server.name,
    status,
    eggName: server.eggId?.name || null,
    locationName: server.locationId?.name || null,
    suspended: Boolean(status === 'suspended' || server.suspended === true),
    suspensionReason: server.suspensionReason || null,
    suspendedUntil: server.suspendedUntil ? new Date(server.suspendedUntil).toISOString() : null,
  };
  if (status === 'queued') {
    const queuedList = await Server.find({ status: 'queued' })
      .select('_id priority createdAt')
      .sort({ priority: -1, createdAt: 1 })
      .lean();
    const idx = queuedList.findIndex((q) => String(q._id) === String(server._id));
    baseDetails.queuePosition = idx !== -1 ? idx + 1 : 1;
    baseDetails.queueTotal = queuedList.length;
    return AppError.conflict('Server is queued for creation', 'ERR_SERVER_QUEUED', baseDetails);
  }
  if (status === 'creating') {
    return AppError.conflict('Server is being created', 'ERR_SERVER_CREATING', baseDetails);
  }
  if (status === 'reinstalling') {
    return AppError.conflict('Server is reinstalling', 'ERR_SERVER_REINSTALLING', baseDetails);
  }
  if (status === 'error') {
    return AppError.conflict('Server provisioning failed', 'ERR_SERVER_ERROR', baseDetails);
  }
  if (status === 'suspended') {
    if (server.suspensionReason === 'renewal_expired') {
      const settings = await getSettings();
      const billingConfig = getBillingConfig(settings);
      const isOwnerPremium = billingConfig.mode === 'classic' && billingConfig.renewal.enabled && billingConfig.renewal.exemptPremiumUsers
        ? await hasActivePremiumPlan(server.owner?._id || server.owner)
        : false;
      baseDetails.renewal = formatServerRenewal(server, billingConfig, isOwnerPremium);
    }
    return AppError.forbidden('Runtime actions are blocked while server is suspended', 'ERR_SERVER_SUSPENDED_ACTION', baseDetails);
  }
  return AppError.conflict('Server is not ready for runtime operations', 'ERR_SERVER_NOT_READY', baseDetails);
}

async function getDetails(ctx) {
  const preloaded = ctx.isAdmin
    ? { server: await findServerById(ctx.serverId) }
    : await findAccessibleServer(ctx.userId, ctx.serverId);
  const pre = preloaded.server;
  let preStatus = String(pre.status || '').toLowerCase();

  if ((preStatus === 'creating' || preStatus === 'reinstalling') && pre.panelServerId) {
    try {
      const panelRes = await getPanelServer(pre.panelServerId);
      const attrs = panelRes?.attributes;
      if (attrs && attrs.status !== 'installing' && attrs?.container?.installed !== false && attrs?.container?.installed !== 0) {
        preStatus = attrs.suspended ? 'suspended' : 'active';
        await Server.updateOne({ _id: pre._id }, { $set: { status: preStatus, suspended: Boolean(attrs.suspended) } });
        const ownerPubId = pre.owner?.publicId;
        await invalidateServerCaches({ userId: ownerPubId || null, publicServerId: pre.publicId });
        if (ownerPubId) {
          await publishEvent(`user:${ownerPubId}:servers`, { type: 'SERVER_ACTIVE', serverId: pre.publicId });
        }
        pre.status = preStatus;
      }
    } catch (panelCheckErr) {
      process.stderr.write(`[ManageInfo] Status check failed for ${pre.publicId}: ${panelCheckErr?.message || panelCheckErr}\n`);
    }
  }

  if (preStatus === 'queued' || preStatus === 'creating' || preStatus === 'reinstalling' || preStatus === 'error') {
    throw await buildNonReadyStatusError(pre, preStatus);
  }
  if (preStatus === 'suspended' || pre.suspended === true) {
    throw await buildNonReadyStatusError(pre, 'suspended');
  }

  const { server, identifier, access } = await resolveManagedServer({ ...ctx, allowSuspended: ctx.isAdmin });
  try {
    const [details, maxUploadBytes, settings] = await Promise.all([
      clientApi.getServerDetails(identifier),
      getServerMaxUploadBytes(server),
      getSettings(),
    ]);
    const billingConfig = getBillingConfig(settings);
    const isOwnerPremium = billingConfig.mode === 'classic' && billingConfig.renewal.enabled && billingConfig.renewal.exemptPremiumUsers
      ? await hasActivePremiumPlan(server.owner?._id || server.owner)
      : false;
    const base = (process.env.PTERO_BASE_URL || '').trim().replace(/\/+$/, '');
    const canSftp = hasPermission(access, 'file.sftp');
    const canReadStartup = hasPermission(access, 'startup.read');
    return {
      server,
      details: {
        ...details,
        invocation: canReadStartup ? details.invocation : '',
        sftpDetails: canSftp ? details.sftpDetails : { ip: '', port: 0 },
        serverId: server.publicId,
        panelUrl: `${base}/server/${identifier}`,
        status: server.status,
        suspended: Boolean(server.status === 'suspended' || server.suspended === true),
        eggName: server.eggId?.name || null,
        eggIcon: server.eggId?.icon || null,
        locationName: server.locationId?.name || null,
        locationFlag: server.locationId?.flag || null,
        maxUploadBytes,
        suspensionReason: server.suspensionReason || null,
        billing: formatServerBilling(server),
        renewal: formatServerRenewal(server, billingConfig, isOwnerPremium),
        access: {
          role: access.role,
          permissions: access.permissions,
        },
      },
    };
  } catch (err) {
    throw mapClientApiError(err, 'ERR_CLIENT_API_FAILED');
  }
}

async function rename(ctx, payload) {
  const { server, identifier } = await resolveManagedServer({ ...ctx, allowSuspended: false });
  try {
    await clientApi.renameServer(identifier, payload);
    await Server.updateOne({ _id: server._id }, { $set: { name: payload.name } });
    const ownerPubId = server.owner?.publicId;
    await invalidateServerCaches({
      userId: ownerPubId || null,
      publicServerId: server.publicId,
    });
    if (ownerPubId) {
      await publishEvent(`user:${ownerPubId}:servers`, {
        type: 'SERVER_UPDATED',
        serverId: server.publicId,
      });
    }
    return { server, result: { ok: true, name: payload.name } };
  } catch (err) {
    throw mapClientApiError(err, 'ERR_CLIENT_API_FAILED');
  }
}

async function reinstall(ctx) {
  const { server, identifier } = await resolveManagedServer({ ...ctx, allowSuspended: false });
  try {
    await clientApi.reinstallServer(identifier);
    await Server.updateOne({ _id: server._id }, { $set: { status: 'reinstalling' } });
    const ownerPubId = server.owner?.publicId;
    await invalidateServerCaches({
      userId: ownerPubId || null,
      publicServerId: server.publicId,
    });
    if (ownerPubId) {
      await publishEvent(`user:${ownerPubId}:servers`, {
        type: 'SERVER_UPDATED',
        serverId: server.publicId,
      });
    }
    if (server.owner?.email) {
      await safeSendEmail('serverReinstalled', server.owner.email, {
        serverName: server.name,
        actorNote: ctx.isAdmin ? 'Administrator' : 'Account Owner / Subuser',
        actionUrl: buildActionUrl(`/servers/${server.publicId}`),
      });
    }
    return { server, result: { ok: true } };
  } catch (err) {
    throw mapClientApiError(err, 'ERR_CLIENT_API_FAILED');
  }
}

async function updateDockerImage(ctx, dockerImage) {
  const { server, identifier } = await resolveManagedServer({ ...ctx, allowSuspended: false });
  try {
    await clientApi.updateDockerImage(identifier, dockerImage);
    return { server, result: { ok: true, dockerImage } };
  } catch (err) {
    throw mapClientApiError(err, 'ERR_CLIENT_API_FAILED');
  }
}

async function getActivity(ctx, query) {
  const { server, identifier } = await resolveManagedServer({ ...ctx, allowSuspended: ctx.isAdmin });
  try {
    return await getMergedServerActivity({
      server,
      identifier,
      isAdmin: ctx.isAdmin,
      actorRole: ctx.actorRole,
      viewerId: ctx.userId,
      page: query.page,
      perPage: query.perPage,
    });
  } catch (err) {
    throw mapClientApiError(err, 'ERR_CLIENT_API_FAILED');
  }
}

module.exports = {
  getDetails,
  rename,
  reinstall,
  updateDockerImage,
  getActivity,
};
