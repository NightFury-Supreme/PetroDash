const Server = require('../../../models/Server');
const { publishEvent } = require('../../../lib/redis');
const { getSettings } = require('../../../lib/settings');
const { withCanonicalServerLock } = require('./servers.admin.shared');
const { invalidateServerCaches } = require('../../../utils/serverCacheInvalidation');
const { invalidateUserCaches } = require('../../../utils/userCacheInvalidation');
const { suspendServer: panelSuspend, unsuspendServer: panelUnsuspend, updateServerDetails } = require('../../../services/pterodactyl');
const { writeAudit } = require('../../../middleware/audit');
const AppError = require('../../../utils/AppError');
const { formatPublicEntity } = require('../../../utils/publicId');
const { getBillingConfig, isServerHourlyMode } = require('../../billing/billing.pricing');
const { computeRenewalExpiry, hasActivePremiumPlan, formatServerRenewal } = require('../../billing/billing.renewal');
const { safeSendEmail, buildActionUrl, formatDateTimeUtc } = require('../../../lib/emailNotifications');
const { isAdminRole, assertStaffCanManageTarget } = require('../../../lib/roles');

function calculateSuspensionExpiry(duration, customUntil, durationMinutes) {
  const now = Date.now();
  if (durationMinutes != null && Number(durationMinutes) > 0) {
    return new Date(now + Number(durationMinutes) * 60 * 1000);
  }
  switch (duration) {
    case '1h': return new Date(now + 1 * 60 * 60 * 1000);
    case '6h': return new Date(now + 6 * 60 * 60 * 1000);
    case '12h': return new Date(now + 12 * 60 * 60 * 1000);
    case '1d': return new Date(now + 24 * 60 * 60 * 1000);
    case '3d': return new Date(now + 3 * 24 * 60 * 60 * 1000);
    case '7d': return new Date(now + 7 * 24 * 60 * 60 * 1000);
    case '14d': return new Date(now + 14 * 24 * 60 * 60 * 1000);
    case '30d': return new Date(now + 30 * 24 * 60 * 60 * 1000);
    case 'custom': {
      if (!customUntil) {
        throw AppError.badRequest('Custom expiration date required', 'ERR_INVALID_EXPIRATION');
      }
      const d = new Date(customUntil);
      if (isNaN(d.getTime()) || d.getTime() <= now) {
        throw AppError.badRequest('Expiration date must be in the future', 'ERR_INVALID_EXPIRATION');
      }
      return d;
    }
    case 'lifetime':
    default:
      return null;
  }
}

function formatSuspensionDescription(reason, suspendedUntil) {
  const cleanReason = (reason || '').trim();
  if (suspendedUntil) {
    const timeStr = formatDateTimeUtc(suspendedUntil);
    return cleanReason ? `${cleanReason}. till ${timeStr}` : `Suspended till ${timeStr}`;
  }
  return cleanReason ? `${cleanReason}. (Lifetime)` : 'Suspended permanently (Lifetime)';
}

const suspendServer = async (id, data, req = null) => {
  return withCanonicalServerLock(id, 5000, async (canonical) => {
    const server = await Server.findById(canonical._id).populate('owner', 'publicId pterodactylUserId username email role');
    if (!server) {
      throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
    }
    if (req?.user) assertStaffCanManageTarget(req, server.owner);

    if (server.status && server.status.toLowerCase() === 'creating') {
      throw AppError.forbidden('Cannot suspend server while it is being created', 'ERR_SERVER_CREATING');
    }

    if (server.status === 'suspended' || server.suspended === true) {
      throw AppError.badRequest('Server is already suspended', 'ERR_SERVER_ALREADY_SUSPENDED');
    }

    const duration = data.duration || 'lifetime';
    const suspendedUntil = calculateSuspensionExpiry(duration, data.customUntil, data.durationMinutes);
    const description = formatSuspensionDescription(data.reason, suspendedUntil);

    if (server.panelServerId) {
      const pteroUserId = server.owner?.pterodactylUserId;
      if (!pteroUserId) {
        throw AppError.badRequest('Owner is missing panel user account', 'ERR_PANEL_USER_NOT_FOUND');
      }
      await panelSuspend(server.panelServerId);
      await updateServerDetails(server.panelServerId, {
        name: server.name,
        user: pteroUserId,
        description,
      });
    }

    server.status = 'suspended';
    server.suspended = true;
    server.suspendedAt = new Date();
    server.suspendedUntil = suspendedUntil;
    server.suspensionReason = (data.reason || '').trim() || null;
    await server.save();

    const publicServerId = server.publicId;
    const ownerPublicId = server.owner?.publicId;

    if (ownerPublicId) {
      await writeAudit(
        req?.user?.publicId || 'system',
        'server.suspend',
        'server',
        publicServerId,
        {
          serverId: publicServerId,
          serverName: server.name,
          targetUserId: ownerPublicId,
          reason: server.suspensionReason || 'No reason provided',
          duration,
          suspendedUntil,
          description,
          category: 'user_activity',
          audience: 'both',
          actorRole: req?.user?.role || 'admin',
          actorUsername: req?.user?.username || 'Staff Operator',
          performedByStaff: Boolean(req?.user),
        }
      );

      await invalidateServerCaches({ userId: ownerPublicId, publicServerId });
      await publishEvent(`user:${ownerPublicId}:servers`, { type: 'SERVER_UPDATED', serverId: publicServerId });
    }

    await writeAudit(req, 'admin.server.suspend', 'server', publicServerId, {
      reason: server.suspensionReason,
      duration,
      suspendedUntil,
      description,
      targetUserId: ownerPublicId,
    });
    if (server.owner?.email) {
      await safeSendEmail('serverSuspendedAdmin', server.owner.email, {
        username: server.owner.username || 'User',
        serverName: server.name,
        reason: server.suspensionReason || 'Suspended by administrator',
        until: suspendedUntil ? formatDateTimeUtc(suspendedUntil) : 'Permanent / Until lifted',
        actionUrl: buildActionUrl(`/servers/${publicServerId}`),
      });
    }

    return { server: formatPublicEntity(server, 'server'), description };
  });
};

const unsuspendServer = async (id, req = null) => {
  return withCanonicalServerLock(id, 5000, async (canonical) => {
    const server = await Server.findById(canonical._id).populate('owner', 'publicId pterodactylUserId username email role');
    if (!server) {
      throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');
    }
    if (req?.user) assertStaffCanManageTarget(req, server.owner);
    if (
      req?.user
      && !isAdminRole(req.user.role)
      && (server.suspensionReason === 'renewal_expired' || server.suspensionReason === 'account_banned')
    ) {
      throw AppError.forbidden('Only administrators can unsuspend billing or banned-account servers', 'ERR_FORBIDDEN');
    }

    if (server.status !== 'suspended' && server.suspended !== true) {
      throw AppError.badRequest('Server is not currently suspended', 'ERR_SERVER_NOT_SUSPENDED');
    }

    const wasRenewalSuspension = server.suspensionReason === 'renewal_expired';
    const settings = await getSettings();
    const billingConfig = getBillingConfig(settings);
    const now = new Date();
    const ownerObjId = server.owner?._id || server.owner;
    const isOwnerPremium = billingConfig.mode === 'classic' && billingConfig.renewal.enabled && billingConfig.renewal.exemptPremiumUsers
      ? await hasActivePremiumPlan(ownerObjId, now)
      : false;
    const currentExpiry = server.renewal?.expiresAt ? new Date(server.renewal.expiresAt) : null;
    const isExpiryDue = !currentExpiry || !Number.isFinite(currentExpiry.getTime()) || currentExpiry.getTime() <= now.getTime();
    const shouldAutoRenew = Boolean(
      billingConfig.mode === 'classic' &&
      billingConfig.renewal.enabled &&
      !isServerHourlyMode(server) &&
      !isOwnerPremium &&
      (wasRenewalSuspension || isExpiryDue)
    );
    const renewalExtendedHours = shouldAutoRenew ? Math.max(1, Number(billingConfig.renewal.intervalHours || 24)) : 0;

    if (server.panelServerId) {
      const pteroUserId = server.owner?.pterodactylUserId;
      if (!pteroUserId) {
        throw AppError.badRequest('Owner is missing panel user account', 'ERR_PANEL_USER_NOT_FOUND');
      }
      await panelUnsuspend(server.panelServerId);
      await updateServerDetails(server.panelServerId, {
        name: server.name,
        user: pteroUserId,
        description: '',
      });
    }

    server.status = 'active';
    server.suspended = false;
    server.suspendedAt = null;
    server.suspendedUntil = null;
    server.suspensionReason = null;
    if (shouldAutoRenew) {
      const newExpiresAt = computeRenewalExpiry(server.renewal?.expiresAt, renewalExtendedHours, now);
      server.renewal = {
        ...(server.renewal?.toObject ? server.renewal.toObject() : (server.renewal || {})),
        expiresAt: newExpiresAt,
        lastRenewedAt: now,
      };
    }
    await server.save();

    const publicServerId = server.publicId;
    const ownerPublicId = server.owner?.publicId;
    const renewalExpiresAtIso = shouldAutoRenew ? server.renewal.expiresAt.toISOString() : null;

    if (ownerPublicId) {
      await writeAudit(
        req?.user?.publicId || 'system',
        'server.unsuspend',
        'server',
        publicServerId,
        {
          serverId: publicServerId,
          serverName: server.name,
          targetUserId: ownerPublicId,
          category: 'user_activity',
          audience: 'both',
          actorRole: req?.user?.role || 'admin',
          actorUsername: req?.user?.username || 'Staff Operator',
          performedByStaff: Boolean(req?.user),
          ...(shouldAutoRenew ? { renewalExtendedHours, renewalExpiresAt: renewalExpiresAtIso } : {}),
        }
      );

      await Promise.all([
        invalidateServerCaches({ userId: ownerPublicId, publicServerId }),
        shouldAutoRenew ? invalidateUserCaches(ownerPublicId) : Promise.resolve(),
      ]);
      await publishEvent(`user:${ownerPublicId}:servers`, { type: 'SERVER_ACTIVE', serverId: publicServerId });
    }

    await writeAudit(req, 'admin.server.unsuspend', 'server', publicServerId, {
      serverName: server.name,
      targetUserId: ownerPublicId,
      ...(shouldAutoRenew ? { renewalExtendedHours, renewalExpiresAt: renewalExpiresAtIso } : {}),
    });
    if (server.owner?.email) {
      await safeSendEmail('serverUnsuspended', server.owner.email, {
        username: server.owner.username || 'User',
        serverName: server.name,
        source: 'Administrator',
        expiresAt: formatDateTimeUtc(server.renewal?.expiresAt),
        actionUrl: buildActionUrl(`/servers/${publicServerId}`),
      });
    }

    return {
      server: formatPublicEntity(server, 'server'),
      renewalExtendedHours,
      renewal: formatServerRenewal(server, billingConfig, isOwnerPremium, now),
    };
  });
};

module.exports = {
  calculateSuspensionExpiry,
  formatSuspensionDescription,
  suspendServer,
  unsuspendServer,
};