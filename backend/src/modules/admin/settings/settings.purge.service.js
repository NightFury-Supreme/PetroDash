const Server = require('../../../models/Server');
const { getOrCreateSettings } = require('./settings.general.service');
const { clearSettingsCache } = require('../../../lib/settings');
const { deleteCache, acquireLock, releaseLock } = require('../../../lib/redis');
const { withLockRenewal } = require('../../../utils/lock');
const { writeAudit } = require('../../../middleware/audit');
const { computeFieldDiffs } = require('../../../utils/safeFields');
const AppError = require('../../../utils/AppError');
const {
  normalizePurgeConfig,
  isServerEligibleForAutoPurge,
  buildExpectedConfirmText,
  executeServerForcePurge,
} = require('./settings.purge.helpers');

const PURGE_RUN_LOCK_KEY = 'admin:server_purge:lock';
const PURGE_RUN_LOCK_TTL_MS = 10 * 60 * 1000;

async function getPurgeSettings() {
  const settings = await getOrCreateSettings();
  const serverPurge = normalizePurgeConfig(settings.serverPurge);
  const dbServers = await Server.find({ status: { $ne: 'deleting' } })
    .select('status suspended suspendedAt suspensionReason')
    .lean();

  const nowMs = Date.now();
  let totalServers = 0;
  let suspendedServers = 0;
  let eligibleSuspendedServers = 0;
  let eligibleMissingTimestamp = 0;

  for (const s of dbServers) {
    totalServers += 1;
    const isSusp = s.status === 'suspended' || s.suspended === true;
    if (!isSusp) continue;
    suspendedServers += 1;
    if (!s.suspendedAt) {
      eligibleMissingTimestamp += 1;
    } else if (isServerEligibleForAutoPurge(s, serverPurge, nowMs)) {
      eligibleSuspendedServers += 1;
    }
  }

  return {
    serverPurge,
    summary: {
      totalServers,
      suspendedServers,
      eligibleSuspendedServers,
      eligibleMissingTimestamp,
    },
  };
}

async function updatePurgeSettings(data, req) {
  const lockKey = 'admin:settings:lock';
  const lockToken = await acquireLock(lockKey, 3000);
  if (!lockToken) throw AppError.conflict('ERR_OPERATION_IN_PROGRESS');

  try {
    const incoming = data.serverPurge || data;
    const settings = await getOrCreateSettings();
    const original = normalizePurgeConfig(settings.serverPurge);
    const mergedRaw = {
      ...original,
      ...(incoming.enabled !== undefined ? { enabled: incoming.enabled } : {}),
      ...(incoming.afterHours !== undefined ? { afterHours: incoming.afterHours } : {}),
      ...(incoming.includeReasons ? { includeReasons: { ...original.includeReasons, ...incoming.includeReasons } } : {}),
      ...(incoming.notifyOwners !== undefined ? { notifyOwners: incoming.notifyOwners } : {}),
      lastAutoPurgeAt: original.lastAutoPurgeAt,
      lastAutoPurgeCount: original.lastAutoPurgeCount,
    };
    const next = normalizePurgeConfig(mergedRaw);
    settings.serverPurge = next;
    settings.markModified('serverPurge');
    await settings.save();

    await clearSettingsCache();
    await Promise.allSettled([
      deleteCache('admin:settings'),
      deleteCache('admin:settings:purge'),
    ]);

    const changes = computeFieldDiffs(incoming, original, next);
    await writeAudit(req, 'admin.settings.update.purge', 'settings', 'purge', { changes });
    return getPurgeSettings();
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

async function runManualPurge(data, req) {
  const { target, respectTimer = false, confirmText } = data;
  const expected = buildExpectedConfirmText(target);
  if (String(confirmText || '').trim().toUpperCase() !== expected) {
    throw AppError.badRequest('Confirmation text does not match', 'ERR_PURGE_CONFIRM_MISMATCH', { expected });
  }

  const lockToken = await acquireLock(PURGE_RUN_LOCK_KEY, PURGE_RUN_LOCK_TTL_MS);
  if (!lockToken) throw AppError.conflict('Server purge is already running', 'ERR_PURGE_IN_PROGRESS');

  try {
    return await withLockRenewal(PURGE_RUN_LOCK_KEY, lockToken, PURGE_RUN_LOCK_TTL_MS, async () => {
      const settings = await getOrCreateSettings();
      const purgeConfig = normalizePurgeConfig(settings.serverPurge);

      const dbFilter = target === 'suspended'
        ? { $or: [{ status: 'suspended' }, { suspended: true }] }
        : { status: { $ne: 'deleting' } };

      const candidates = await Server.find(dbFilter)
        .populate('owner', 'publicId email username')
        .populate('eggId', 'publicId')
        .populate('locationId', 'publicId')
        .lean();

      const nowMs = Date.now();
      const selected = candidates.filter((s) => {
        if (target === 'suspended' && respectTimer) {
          return isServerEligibleForAutoPurge(s, purgeConfig, nowMs);
        }
        return true;
      });

      const reason = target === 'suspended'
        ? 'Suspended server purged by administrator'
        : 'All servers force-purged by administrator';

      const result = await executeServerForcePurge({
        servers: selected,
        req,
        reason,
        notifyOwners: purgeConfig.notifyOwners,
        source: 'manual_purge',
      });

      await writeAudit(req, 'admin.server.purge.run', 'server', target, {
        target,
        respectTimer: Boolean(respectTimer),
        matchedCount: selected.length,
        ...result,
      }).catch((audErr) => process.stderr.write(`[Purge] summary audit failed: ${audErr.message}\n`));

      const overview = await getPurgeSettings();
      return {
        ok: true,
        target,
        matchedCount: selected.length,
        ...result,
        overview,
      };
    });
  } finally {
    await releaseLock(PURGE_RUN_LOCK_KEY, lockToken);
  }
}

module.exports = {
  PURGE_RUN_LOCK_KEY,
  PURGE_RUN_LOCK_TTL_MS,
  getPurgeSettings,
  updatePurgeSettings,
  runManualPurge,
};
