const Server = require('../../../models/Server');
const clientApi = require('../../../services/pterodactylClient');
const { publishEvent } = require('../../../lib/redis');
const { invalidateServerCaches } = require('../../../utils/serverCacheInvalidation');
const { mapClientApiError, resolveManagedServer } = require('../server.runtime.helpers');
const { getServerMaxUploadBytes } = require('./manage.uploadLimit');
const { getMergedServerActivity } = require('./manage.activity.service');
const { hasPermission } = require('../server.permissions');
const { formatServerBilling } = require('../../billing/billing.serverHooks');
const { getSettings } = require('../../../lib/settings');
const { getBillingConfig } = require('../../billing/billing.pricing');
const { hasActivePremiumPlan, formatServerRenewal } = require('../../billing/billing.renewal');

async function getDetails(ctx) {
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
