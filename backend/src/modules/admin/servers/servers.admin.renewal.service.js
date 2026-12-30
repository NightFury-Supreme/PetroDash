const Server = require('../../../models/Server');
const { getSettings } = require('../../../lib/settings');
const { publishEvent } = require('../../../lib/redis');
const { withEntityLock } = require('../../../lib/entityLock');
const { invalidateServerCaches } = require('../../../utils/serverCacheInvalidation');
const { invalidateUserCaches } = require('../../../utils/userCacheInvalidation');
const { extractAdminActor } = require('../../../utils/controllerHelpers');
const { writeAudit } = require('../../../middleware/audit');
const { logUserActivity } = require('../../../middleware/userActivity');
const AppError = require('../../../utils/AppError');
const { doUnsuspend } = require('../../../jobs/serverComplianceUtils');
const { getBillingConfig, isServerHourlyMode } = require('../../billing/billing.pricing');
const { MS_PER_HOUR, computeRenewalExpiry, hasActivePremiumPlan, formatServerRenewal } = require('../../billing/billing.renewal');
const { safeSendEmail, buildActionUrl, formatDateTimeUtc } = require('../../../lib/emailNotifications');

const NON_RENEWABLE_STATUSES = new Set(['queued', 'creating', 'reinstalling', 'error', 'deleting']);

async function adminRenewServer(req, serverId, payload = {}) {
  return withEntityLock(Server, serverId, 'server:renew', 15000, async (canon) => {
    const [settings, server] = await Promise.all([
      getSettings(),
      Server.findById(canon._id).populate('owner', 'publicId pterodactylUserId username email'),
    ]);
    if (!server) throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');

    const billingConfig = getBillingConfig(settings);
    if (billingConfig.mode !== 'classic' || !billingConfig.renewal.enabled) {
      throw AppError.badRequest('Server renewal is not enabled', 'ERR_RENEWAL_DISABLED');
    }
    if (isServerHourlyMode(server)) {
      throw AppError.badRequest('Pay-As-You-Go servers do not use renewal', 'ERR_RENEWAL_NOT_APPLICABLE');
    }
    if (NON_RENEWABLE_STATUSES.has(String(server.status || '').toLowerCase())) {
      throw AppError.badRequest('Server cannot be renewed in its current state', 'ERR_SERVER_NOT_RENEWABLE');
    }

    const isSuspended = server.status === 'suspended' || server.suspended === true;
    if (isSuspended && server.suspensionReason !== 'renewal_expired') {
      throw AppError.badRequest('Server is suspended for another reason and cannot be renewed', 'ERR_SERVER_SUSPENDED_OTHER_REASON');
    }

    const intervalHours = Math.max(1, Number(billingConfig.renewal.intervalHours || 24));
    let totalHours;
    if (typeof payload.hours === 'number' && Number.isInteger(payload.hours)) {
      totalHours = payload.hours;
    } else {
      const periods = Math.floor(Number(payload.periods || 1));
      totalHours = periods * intervalHours;
    }
    if (!Number.isInteger(totalHours) || totalHours < 1 || totalHours > 8760) {
      throw AppError.badRequest('Renewal duration must be between 1 and 8760 hours', 'ERR_INVALID_PAYLOAD');
    }

    const now = new Date();
    const newExpiresAt = computeRenewalExpiry(server.renewal?.expiresAt, totalHours, now);
    const renewalSet = { 'renewal.expiresAt': newExpiresAt, 'renewal.lastRenewedAt': now };
    const baseRenewal = server.renewal?.toObject ? server.renewal.toObject() : (server.renewal || {});

    const ownerPublicId = server.owner?.publicId || null;
    let unsuspended = false;
    if (isSuspended && server.suspensionReason === 'renewal_expired') {
      await doUnsuspend(server, {
        throwOnError: true,
        extraSet: renewalSet,
        source: 'admin_renewal',
      });
      unsuspended = true;
    } else {
      await Server.updateOne({ _id: server._id }, { $set: renewalSet });
      await invalidateServerCaches({ userId: ownerPublicId, publicServerId: server.publicId });
      if (ownerPublicId) {
        await invalidateUserCaches(ownerPublicId);
        await publishEvent(`user:${ownerPublicId}:servers`, { type: 'SERVER_UPDATED', serverId: server.publicId });
      }
    }
    server.renewal = {
      ...baseRenewal,
      expiresAt: newExpiresAt,
      lastRenewedAt: now,
    };

    const actor = extractAdminActor(req);
    await writeAudit(req, 'admin.server.renewal.renewed', 'server', server.publicId, {
      serverId: server.publicId,
      serverName: server.name,
      targetUserId: ownerPublicId,
      totalHours,
      expiresAt: newExpiresAt.toISOString(),
      unsuspended,
      charged: 0,
      ...actor,
    });
    if (ownerPublicId) {
      await logUserActivity(req, 'server.renewal.renewed', {
        serverId: server.publicId,
        serverName: server.name,
        totalHours,
        expiresAt: newExpiresAt.toISOString(),
        unsuspended,
        charged: 0,
        performedByStaff: true,
      }, ownerPublicId);
    }
    if (server.owner?.email) {
      await safeSendEmail('serverRenewedByAdmin', server.owner.email, {
        username: server.owner.username || 'User',
        serverName: server.name,
        hoursAdded: totalHours,
        expiresAt: formatDateTimeUtc(newExpiresAt),
        unsuspended: unsuspended ? 'Yes' : 'No',
        actionUrl: buildActionUrl(`/servers/${server.publicId}`),
      });
    }

    const isOwnerPremium = billingConfig.renewal.exemptPremiumUsers && server.owner?._id
      ? await hasActivePremiumPlan(server.owner._id, now)
      : false;

    return {
      ok: true,
      serverId: server.publicId,
      totalHours,
      intervalHours,
      msPerHour: MS_PER_HOUR,
      expiresAt: newExpiresAt.toISOString(),
      unsuspended,
      renewal: formatServerRenewal(server, billingConfig, isOwnerPremium, now),
    };
  }, { notFoundCode: 'ERR_SERVER_NOT_FOUND', errorMessage: 'Renewal already in progress, please wait', errorCode: 'ERR_RENEWAL_LOCKED' });
}

module.exports = { adminRenewServer };
