const AuditLog = require('../../models/AuditLog');
const { deleteCachePattern } = require('../../lib/redis');
const { generatePublicId } = require('../../utils/publicId');
const { writeAudit } = require('../../middleware/audit');
const { roundCoins } = require('./billing.pricing');

async function clearBillingLogCaches(userPublicId) {
  const ops = [deleteCachePattern('admin:logs:*')];
  if (userPublicId) {
    ops.push(
      deleteCachePattern(`user:activity:${userPublicId}:*`),
      deleteCachePattern(`admin:users:activity:${userPublicId}:*`)
    );
  }
  await Promise.allSettled(ops);
}

async function upsertHourlyBillingAudit({
  userPublicId,
  serverPublicId,
  serverName,
  charged,
  hourlyRate,
  balanceAfter,
  elapsedSeconds = 0,
  hourBucket,
  reason = 'hourly_usage',
  now = new Date(),
}) {
  const safeCharged = roundCoins(charged);
  if (safeCharged <= 0 || !serverPublicId) return null;

  const bucket = hourBucket || now.toISOString().slice(0, 13);
  const safeElapsed = Math.max(0, Math.floor(Number(elapsedSeconds || 0)));
  const doc = await AuditLog.findOneAndUpdate(
    {
      action: 'server.billing.charge',
      resourceType: 'server',
      resourceId: serverPublicId,
      'meta.hourBucket': bucket,
    },
    [
      {
        $set: {
          publicId: { $ifNull: ['$publicId', generatePublicId('auditLog')] },
          actorId: { $ifNull: ['$actorId', 'system'] },
          actorRole: { $ifNull: ['$actorRole', 'system'] },
          actorUsername: { $ifNull: ['$actorUsername', 'system'] },
          action: 'server.billing.charge',
          resourceType: 'server',
          resourceId: serverPublicId,
          targetUserId: userPublicId ? String(userPublicId) : null,
          category: 'billing_event',
          severity: 'INFO',
          success: true,
          meta: {
            $mergeObjects: [
              { $ifNull: ['$meta', {}] },
              {
                hourBucket: bucket,
                serverName: serverName || '',
                charged: { $round: [{ $add: [{ $ifNull: ['$meta.charged', 0] }, safeCharged] }, 2] },
                elapsedSeconds: { $add: [{ $ifNull: ['$meta.elapsedSeconds', 0] }, safeElapsed] },
                hourlyRate: roundCoins(hourlyRate),
                balanceAfter: roundCoins(balanceAfter),
                reason,
                lastChargedAt: now,
              },
            ],
          },
          createdAt: { $ifNull: ['$createdAt', now] },
          updatedAt: now,
        },
      },
    ],
    { upsert: true, returnDocument: 'after', updatePipeline: true }
  );

  await clearBillingLogCaches(userPublicId);
  return doc;
}

async function writeBillingEventAudit({
  actorId = 'system',
  actorRole = null,
  userPublicId,
  serverPublicId = null,
  serverName = '',
  action,
  charged,
  hourlyRate = 0,
  balanceAfter = 0,
  elapsedSeconds = 0,
  reason = 'billing_event',
  severity = 'INFO',
  extra = {},
}) {
  const resourceType = serverPublicId ? 'server' : 'user';
  const resourceId = serverPublicId || userPublicId || 'system';
  const meta = {
    targetUserId: userPublicId ? String(userPublicId) : null,
    serverName,
    charged: roundCoins(charged),
    hourlyRate: roundCoins(hourlyRate),
    balanceAfter: roundCoins(balanceAfter),
    ...(elapsedSeconds > 0 ? { elapsedSeconds: Math.floor(elapsedSeconds) } : {}),
    reason,
    category: 'billing_event',
    severity,
    ...extra,
  };
  if (actorRole) meta.actorRole = actorRole;
  await writeAudit(actorId, action, resourceType, resourceId, meta);
  await clearBillingLogCaches(userPublicId);
}

async function recordBillingDebitAudit({ server, ownerDoc, debit, rate, billableSeconds, reason, now }) {
  if (!debit || debit.charged <= 0) return;
  if (debit.exhausted) {
    await writeBillingEventAudit({
      userPublicId: ownerDoc.publicId,
      serverPublicId: server.publicId,
      serverName: server.name,
      action: 'server.billing.exhausted',
      charged: debit.charged,
      hourlyRate: rate,
      balanceAfter: 0,
      elapsedSeconds: billableSeconds,
      reason: 'balance_exhausted',
      severity: 'WARNING',
    }).catch((err) => {
      process.stderr.write(`[BillingAudit] Exhausted audit failed for ${server.publicId}: ${err?.message || err}\n`);
    });
    return;
  }
  if (reason !== 'hourly_usage') {
    await writeBillingEventAudit({
      userPublicId: ownerDoc.publicId,
      serverPublicId: server.publicId,
      serverName: server.name,
      action: 'server.billing.stop_flush',
      charged: debit.charged,
      hourlyRate: rate,
      balanceAfter: debit.balanceAfter,
      elapsedSeconds: billableSeconds,
      reason,
    }).catch((err) => {
      process.stderr.write(`[BillingAudit] Stop flush audit failed for ${server.publicId}: ${err?.message || err}\n`);
    });
    return;
  }
  await upsertHourlyBillingAudit({
    userPublicId: ownerDoc.publicId,
    serverPublicId: server.publicId,
    serverName: server.name,
    charged: debit.charged,
    hourlyRate: rate,
    balanceAfter: debit.balanceAfter,
    elapsedSeconds: billableSeconds,
    hourBucket: now.toISOString().slice(0, 13),
    reason,
    now,
  }).catch((err) => {
    process.stderr.write(`[BillingAudit] Usage rollup failed for ${server.publicId}: ${err?.message || err}\n`);
  });
}

module.exports = {
  upsertHourlyBillingAudit,
  writeBillingEventAudit,
  recordBillingDebitAudit,
  clearBillingLogCaches,
};
