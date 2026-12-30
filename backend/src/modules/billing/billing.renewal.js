const Server = require('../../models/Server');
const User = require('../../models/User');
const UserPlan = require('../../models/UserPlan');
const { getSettings } = require('../../lib/settings');
const { publishEvent } = require('../../lib/redis');
const { withEntityLock } = require('../../lib/entityLock');
const { invalidateServerCaches } = require('../../utils/serverCacheInvalidation');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const { buildIdFilter } = require('../../utils/publicId');
const AppError = require('../../utils/AppError');
const { doUnsuspend } = require('../../jobs/serverComplianceUtils');
const { getBillingConfig, isServerHourlyMode, roundCoins } = require('./billing.pricing');
const { debitUserCoinsAtomic, creditUserCoinsAtomic } = require('./billing.wallet');
const { writeBillingEventAudit } = require('./billing.audit');
const { safeSendEmail, buildActionUrl, formatDateTimeUtc } = require('../../lib/emailNotifications');

const MS_PER_HOUR = 60 * 60 * 1000;
const NON_RENEWABLE_STATUSES = new Set(['queued', 'creating', 'reinstalling', 'error', 'deleting']);

function activePlanFilter(now = new Date()) {
  return {
    status: 'active',
    $or: [{ isLifetime: true }, { expiresAt: null }, { expiresAt: { $gt: now } }],
  };
}

async function getPremiumOwnerIds(ownerIds = [], now = new Date()) {
  const uniqueIds = [...new Set(ownerIds.filter(Boolean).map((id) => String(id)))];
  if (uniqueIds.length === 0) return new Set();
  const docs = await UserPlan.find({
    userId: { $in: uniqueIds },
    ...activePlanFilter(now),
  })
    .select('userId')
    .lean();
  return new Set(docs.map((doc) => String(doc.userId)));
}

async function hasActivePremiumPlan(ownerId, now = new Date()) {
  if (!ownerId) return false;
  return Boolean(await UserPlan.exists({ userId: ownerId, ...activePlanFilter(now) }));
}

function computeRenewalExpiry(currentExpiresAt, intervalHours, now = new Date()) {
  const hours = Math.max(1, Math.floor(Number(intervalHours || 1)));
  const current = currentExpiresAt ? new Date(currentExpiresAt) : null;
  const baseMs = current && Number.isFinite(current.getTime()) && current.getTime() > now.getTime()
    ? current.getTime()
    : now.getTime();
  return new Date(baseMs + hours * MS_PER_HOUR);
}

function formatServerRenewal(server, billingConfig, isOwnerPremium = false, now = new Date()) {
  const renewalCfg = billingConfig?.renewal;
  if (
    !renewalCfg?.enabled ||
    billingConfig?.mode !== 'classic' ||
    isServerHourlyMode(server)
  ) {
    return {
      enabled: false,
      required: false,
      exempt: false,
      exemptReason: null,
      expiresAt: null,
      graceUntil: null,
      costCoins: 0,
      intervalHours: 0,
      isExpired: false,
      inGrace: false,
      lastRenewedAt: null,
      totalCoinsRenewed: 0,
    };
  }

  const exempt = Boolean(renewalCfg.exemptPremiumUsers && isOwnerPremium);
  const rawExpires = server?.renewal?.expiresAt ? new Date(server.renewal.expiresAt) : null;
  const expiresAt = rawExpires && Number.isFinite(rawExpires.getTime()) ? rawExpires : null;
  const graceUntil = expiresAt ? new Date(expiresAt.getTime() + Math.max(0, renewalCfg.graceHours) * MS_PER_HOUR) : null;
  const nowMs = now.getTime();
  const missingExpiry = !expiresAt && !NON_RENEWABLE_STATUSES.has(String(server?.status || '').toLowerCase());
  const isExpired = !exempt && (missingExpiry || Boolean(expiresAt && expiresAt.getTime() <= nowMs));
  const inGrace = !exempt && Boolean(expiresAt && expiresAt.getTime() <= nowMs && graceUntil && graceUntil.getTime() > nowMs);

  return {
    enabled: true,
    required: !exempt,
    exempt,
    exemptReason: exempt ? 'premium' : null,
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
    graceUntil: graceUntil ? graceUntil.toISOString() : null,
    costCoins: roundCoins(renewalCfg.costCoins),
    intervalHours: renewalCfg.intervalHours,
    isExpired,
    inGrace,
    lastRenewedAt: server?.renewal?.lastRenewedAt ? new Date(server.renewal.lastRenewedAt).toISOString() : null,
    totalCoinsRenewed: roundCoins(server?.renewal?.totalCoinsRenewed || 0),
  };
}

async function isServerRenewalExpired(server, now = new Date()) {
  if (!server || isServerHourlyMode(server)) return false;
  if (NON_RENEWABLE_STATUSES.has(String(server.status || '').toLowerCase())) return false;
  const rawExpires = server?.renewal?.expiresAt ? new Date(server.renewal.expiresAt) : null;
  const hasValidExpiry = rawExpires && Number.isFinite(rawExpires.getTime());
  if (hasValidExpiry && rawExpires.getTime() > now.getTime()) return false;
  const settings = await getSettings();
  const billingConfig = getBillingConfig(settings);
  if (billingConfig.mode !== 'classic' || !billingConfig.renewal.enabled) return false;
  const ownerId = server?.owner?._id || server?.owner;
  if (billingConfig.renewal.exemptPremiumUsers && await hasActivePremiumPlan(ownerId, now)) return false;
  return true;
}

async function assertServerRenewalActive(server, now = new Date()) {
  if (await isServerRenewalExpired(server, now)) {
    const rawExpires = server?.renewal?.expiresAt ? new Date(server.renewal.expiresAt) : null;
    throw AppError.forbidden(
      'Server renewal has expired. Please renew your server to start it.',
      'ERR_RENEWAL_EXPIRED',
      { expiresAt: rawExpires && Number.isFinite(rawExpires.getTime()) ? rawExpires.toISOString() : null }
    );
  }
}

async function renewServer({ userId, serverId, periods = 1 }) {
  return withEntityLock(Server, serverId, 'server:renew', 15000, async (canon) => {
    const rawPeriods = Number(periods);
    if (!Number.isInteger(rawPeriods) || rawPeriods < 1 || rawPeriods > 720) {
      throw AppError.badRequest('Renewal quantity must be between 1 and 720', 'ERR_INVALID_PAYLOAD');
    }
    const safePeriods = rawPeriods;

    const [settings, user, server] = await Promise.all([
      getSettings(),
      User.findOne(buildIdFilter(userId)).select('_id publicId username email role coins').lean(),
      Server.findById(canon._id).populate('owner', 'publicId pterodactylUserId'),
    ]);

    if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
    if (!server) throw AppError.notFound('Server not found', 'ERR_SERVER_NOT_FOUND');

    const ownerObjId = server.owner?._id || server.owner;
    if (String(ownerObjId) !== String(user._id)) {
      throw AppError.forbidden('Only the server owner can renew this server', 'ERR_FORBIDDEN');
    }

    const billingConfig = getBillingConfig(settings);
    if (billingConfig.mode !== 'classic' || !billingConfig.renewal.enabled) {
      throw AppError.forbidden('Server renewal is not enabled', 'ERR_RENEWAL_DISABLED');
    }
    if (isServerHourlyMode(server)) {
      throw AppError.badRequest('Pay-As-You-Go servers do not use renewal', 'ERR_RENEWAL_NOT_APPLICABLE');
    }
    if (NON_RENEWABLE_STATUSES.has(server.status)) {
      throw AppError.badRequest('Server cannot be renewed in its current state', 'ERR_SERVER_NOT_RENEWABLE');
    }

    const now = new Date();
    const isPremium = await hasActivePremiumPlan(user._id, now);
    if (billingConfig.renewal.exemptPremiumUsers && isPremium) {
      throw AppError.badRequest('Premium users are exempt from server renewal', 'ERR_RENEWAL_EXEMPT');
    }

    const isSuspended = server.status === 'suspended' || server.suspended === true;
    if (isSuspended && server.suspensionReason !== 'renewal_expired') {
      throw AppError.badRequest('Server is suspended for another reason and cannot be renewed', 'ERR_SERVER_SUSPENDED_OTHER_REASON');
    }

    const intervalHours = billingConfig.renewal.intervalHours;
    const totalHours = intervalHours * safePeriods;
    if (totalHours > 8760) {
      throw AppError.badRequest('Cannot renew for more than 8760 hours (1 year) at once', 'ERR_INVALID_PAYLOAD');
    }
    const unitCost = roundCoins(billingConfig.renewal.costCoins);
    if (unitCost <= 0) {
      if (safePeriods > 1) {
        throw AppError.badRequest('Free renewals only extend by the configured interval', 'ERR_INVALID_PAYLOAD');
      }
      const existingExpiry = server.renewal?.expiresAt ? new Date(server.renewal.expiresAt).getTime() : 0;
      const capMs = now.getTime() + intervalHours * MS_PER_HOUR;
      if (Number.isFinite(existingExpiry) && existingExpiry >= capMs) {
        throw AppError.badRequest('Free renewal cannot be stacked beyond one interval', 'ERR_RENEWAL_ALREADY_ACTIVE');
      }
    }

    const costCoins = roundCoins(unitCost * safePeriods);
    const debit = await debitUserCoinsAtomic({
      userId: user._id,
      amount: costCoins,
      type: 'server_renewal_charge',
      serverId: server._id,
      description: `Renewed ${server.name} for ${totalHours} hour(s)`,
      meta: { serverPublicId: server.publicId, intervalHours, periods: safePeriods, totalHours },
    });

    if (!debit.ok) {
      throw AppError.badRequest(
        `Insufficient coins. ${costCoins} coins required to renew for ${totalHours} hour(s).`,
        'ERR_INSUFFICIENT_COINS',
        { required: costCoins, available: roundCoins(user.coins || 0) }
      );
    }

    const computedExpiry = computeRenewalExpiry(server.renewal?.expiresAt, totalHours, now);
    const newExpiresAt = unitCost <= 0
      ? new Date(Math.min(computedExpiry.getTime(), now.getTime() + intervalHours * MS_PER_HOUR))
      : computedExpiry;

    let unsuspended = false;
    const renewalSet = { 'renewal.expiresAt': newExpiresAt, 'renewal.lastRenewedAt': now };
    const renewalInc = { 'renewal.totalCoinsRenewed': debit.charged };
    try {
      if (isSuspended && server.suspensionReason === 'renewal_expired') {
        await doUnsuspend(server, { throwOnError: true, source: 'manual_renewal', extraSet: renewalSet, extraInc: renewalInc });
        unsuspended = true;
      } else {
        await Server.updateOne({ _id: server._id }, { $set: renewalSet, $inc: renewalInc });
        await invalidateServerCaches({ userId: user.publicId, publicServerId: server.publicId });
        await invalidateUserCaches(user.publicId);
        await publishEvent(`user:${user.publicId}:servers`, { type: 'SERVER_UPDATED', serverId: server.publicId });
      }
    } catch (updateErr) {
      if (debit.charged > 0 && !updateErr?.panelUnsuspended) {
        await creditUserCoinsAtomic({
          userId: user._id,
          amount: debit.charged,
          type: 'refund',
          serverId: server._id,
          description: `Refund: failed renewal for ${server.name}`,
          meta: { serverPublicId: server.publicId },
        }).catch((refundErr) => {
          process.stderr.write(`[BillingRenewal] Refund failed for ${server.publicId}: ${refundErr?.message || refundErr}\n`);
        });
      }
      throw updateErr;
    }

    await writeBillingEventAudit({
      actorId: user.publicId,
      actorRole: user.role || 'user',
      userPublicId: user.publicId,
      serverPublicId: server.publicId,
      serverName: server.name,
      action: 'server.renewal.renewed',
      charged: debit.charged,
      hourlyRate: 0,
      balanceAfter: debit.balanceAfter,
      reason: 'manual_renewal',
      extra: { intervalHours, periods: safePeriods, totalHours, expiresAt: newExpiresAt.toISOString(), unsuspended },
    }).catch((auditErr) => {
      process.stderr.write(`[BillingRenewal] Audit write failed for ${server.publicId}: ${auditErr?.message || auditErr}\n`);
    });

    if (user.email) {
      await safeSendEmail('serverRenewed', user.email, {
        username: user.username || 'User',
        serverName: server.name,
        hoursAdded: totalHours,
        costCoins: debit.charged,
        expiresAt: formatDateTimeUtc(newExpiresAt),
        newBalance: debit.balanceAfter,
        actionUrl: buildActionUrl(`/servers/${server.publicId}`),
      });
    }

    return {
      ok: true,
      serverId: server.publicId,
      charged: debit.charged,
      balanceAfter: debit.balanceAfter,
      intervalHours,
      periods: safePeriods,
      totalHours,
      expiresAt: newExpiresAt.toISOString(),
      unsuspended,
    };
  }, { notFoundCode: 'ERR_SERVER_NOT_FOUND', errorMessage: 'Renewal already in progress, please wait', errorCode: 'ERR_RENEWAL_LOCKED' });
}

module.exports = {
  MS_PER_HOUR,
  activePlanFilter,
  getPremiumOwnerIds,
  hasActivePremiumPlan,
  computeRenewalExpiry,
  formatServerRenewal,
  isServerRenewalExpired,
  assertServerRenewalActive,
  renewServer,
};
