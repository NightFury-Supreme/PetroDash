'use strict';

const Server = require('../models/Server');
const UserPlan = require('../models/UserPlan');
const { getSettings } = require('../lib/settings');
const { acquireLock, releaseLock, getCacheMany, setCache, deleteCache } = require('../lib/redis');
const { withLockRenewal } = require('../utils/lock');
const { runBoundedTasks } = require('../lib/backgroundEmailQueue');
const { getBillingConfig, roundCoins } = require('../modules/billing/billing.pricing');
const { getPremiumOwnerIds, MS_PER_HOUR } = require('../modules/billing/billing.renewal');
const { safeSendEmail, buildActionUrl, formatDateTimeUtc } = require('../lib/emailNotifications');

const INTERVAL_MS = 10 * 60 * 1000;
const LOCK_KEY = 'job:email-reminders';
const LOCK_TTL_MS = 90 * 1000;
const DEDUPE_CLAIM_TTL_SECONDS = 300;
let reminderTimer = null;

async function collectRenewalReminders(billingConfig, now, pendingEmails) {
  if (billingConfig.mode !== 'classic' || !billingConfig.renewal.enabled) return;
  const maxWindowMs = 24 * MS_PER_HOUR;
  const servers = await Server.find({
    status: 'active',
    suspended: { $ne: true },
    'billing.mode': { $ne: 'hourly' },
    'renewal.expiresAt': { $gt: now, $lte: new Date(now.getTime() + maxWindowMs) },
  })
    .populate('owner', '_id publicId username email')
    .select('publicId name owner renewal billing')
    .lean();

  if (servers.length === 0) return;

  const ownerIds = servers.map((s) => s.owner?._id).filter(Boolean);
  const premiumOwnerIds = billingConfig.renewal.exemptPremiumUsers
    ? await getPremiumOwnerIds(ownerIds, now)
    : new Set();

  const candidates = [];
  for (const srv of servers) {
    const owner = srv.owner;
    if (!owner?.email) continue;
    if (billingConfig.renewal.exemptPremiumUsers && premiumOwnerIds.has(String(owner._id))) continue;
    const expiresAt = new Date(srv.renewal.expiresAt);
    const hoursLeft = (expiresAt.getTime() - now.getTime()) / MS_PER_HOUR;
    const bucket = hoursLeft <= 3 ? '3h' : '24h';
    const dedupeKey = `email:rem:renewal:${srv.publicId}:${expiresAt.getTime()}:${bucket}`;
    candidates.push({ srv, owner, expiresAt, hoursLeft, dedupeKey });
  }
  if (candidates.length === 0) return;

  const existing = await getCacheMany(candidates.map((c) => c.dedupeKey));
  const claimed = [];
  for (let i = 0; i < candidates.length; i += 1) {
    if (existing[i]) continue;
    const item = candidates[i];
    claimed.push(item);
    pendingEmails.push(async () => {
      let sent = false;
      try {
        sent = await safeSendEmail('serverRenewalReminder', item.owner.email, {
          username: item.owner.username || 'User',
          serverName: item.srv.name,
          timeLeft: `${Math.max(1, Math.ceil(item.hoursLeft))}h`,
          expiresAt: formatDateTimeUtc(item.expiresAt),
          costCoins: roundCoins(billingConfig.renewal.costCoins || 0),
          actionUrl: buildActionUrl(`/servers/${item.srv.publicId}`),
        });
      } catch (sendErr) {
        process.stderr.write(`[EmailReminders] renewal send failed for ${item.srv.publicId}: ${sendErr?.message || sendErr}\n`);
      }
      if (sent) await setCache(item.dedupeKey, '1', 36 * 60 * 60);
      else await deleteCache(item.dedupeKey);
    });
  }
  if (claimed.length > 0) {
    await runBoundedTasks(
      claimed.map((item) => () => setCache(item.dedupeKey, 'pending', DEDUPE_CLAIM_TTL_SECONDS)),
      20
    );
  }
}

async function collectLowBalanceReminders(billingConfig, pendingEmails) {
  if (billingConfig.mode !== 'hourly') return;
  const servers = await Server.find({
    'billing.mode': 'hourly',
    status: 'active',
    suspended: { $ne: true },
  })
    .populate('owner', '_id publicId username email coins')
    .select('owner billing.hourlyRate')
    .lean();

  const byUser = new Map();
  for (const srv of servers) {
    const owner = srv.owner;
    if (!owner?.email) continue;
    const rate = Number(srv.billing?.hourlyRate || 0);
    if (!Number.isFinite(rate) || rate <= 0) continue;
    const key = String(owner._id);
    if (!byUser.has(key)) byUser.set(key, { owner, totalRate: 0, count: 0 });
    const entry = byUser.get(key);
    entry.totalRate += rate;
    entry.count += 1;
  }

  const candidates = [];
  for (const { owner, totalRate, count } of byUser.values()) {
    const balance = roundCoins(owner.coins || 0);
    if (balance <= 0 || totalRate <= 0) continue;
    const hoursLeft = balance / totalRate;
    if (hoursLeft > 24) continue;
    const bucket = hoursLeft <= 6 ? '6h' : '24h';
    const ttl = bucket === '6h' ? 12 * 60 * 60 : 24 * 60 * 60;
    const dedupeKey = `email:rem:lowbal:${owner.publicId}:${bucket}`;
    candidates.push({ owner, totalRate, count, balance, hoursLeft, ttl, dedupeKey });
  }
  if (candidates.length === 0) return;

  const existing = await getCacheMany(candidates.map((c) => c.dedupeKey));
  const claimed = [];
  for (let i = 0; i < candidates.length; i += 1) {
    if (existing[i]) continue;
    const item = candidates[i];
    claimed.push(item);
    pendingEmails.push(async () => {
      let sent = false;
      try {
        sent = await safeSendEmail('serverLowBalance', item.owner.email, {
          username: item.owner.username || 'User',
          balance: item.balance,
          hourlyRate: roundCoins(item.totalRate),
          hoursLeft: Math.max(0.1, Number(item.hoursLeft.toFixed(1))),
          runningCount: item.count,
          actionUrl: buildActionUrl('/shop'),
        });
      } catch (sendErr) {
        process.stderr.write(`[EmailReminders] low-balance send failed for ${item.owner.publicId}: ${sendErr?.message || sendErr}\n`);
      }
      if (sent) await setCache(item.dedupeKey, '1', item.ttl);
      else await deleteCache(item.dedupeKey);
    });
  }
  if (claimed.length > 0) {
    await runBoundedTasks(
      claimed.map((item) => () => setCache(item.dedupeKey, 'pending', DEDUPE_CLAIM_TTL_SECONDS)),
      20
    );
  }
}

async function collectExpiredPlans(now, pendingEmails) {
  const expired = await UserPlan.find({
    status: 'active',
    isLifetime: { $ne: true },
    expiresAt: { $ne: null, $lte: now },
  })
    .populate('userId', 'publicId username email')
    .populate('planId', 'name')
    .limit(100)
    .lean();

  for (const up of expired) {
    const updated = await UserPlan.findOneAndUpdate(
      { _id: up._id, status: 'active' },
      { $set: { status: 'expired' } },
      { returnDocument: 'after' }
    ).lean();
    if (!updated || !up.userId?.email) continue;
    pendingEmails.push(() => safeSendEmail('planExpired', up.userId.email, {
      username: up.userId.username || 'User',
      planName: up.planId?.name || 'Plan',
      expiresAt: formatDateTimeUtc(up.expiresAt),
      actionUrl: buildActionUrl('/shop'),
    }));
  }
}

async function runEmailRemindersSweep() {
  const lockToken = await acquireLock(LOCK_KEY, LOCK_TTL_MS);
  if (!lockToken) return;
  const pendingEmails = [];
  try {
    await withLockRenewal(LOCK_KEY, lockToken, LOCK_TTL_MS, async () => {
      const settings = await getSettings();
      const billingConfig = getBillingConfig(settings);
      const now = new Date();
      await collectRenewalReminders(billingConfig, now, pendingEmails);
      await collectLowBalanceReminders(billingConfig, pendingEmails);
      await collectExpiredPlans(now, pendingEmails);
    });
  } catch (err) {
    process.stderr.write(`[EmailReminders] sweep failed: ${err?.message || err}\n`);
  } finally {
    await releaseLock(LOCK_KEY, lockToken);
  }
  if (pendingEmails.length > 0) {
    await runBoundedTasks(pendingEmails, 5);
  }
}

let reminderStartupTimer = null;

function startEmailRemindersJob() {
  if (reminderTimer || reminderStartupTimer) return;
  reminderStartupTimer = setTimeout(() => {
    reminderStartupTimer = null;
    runEmailRemindersSweep();
  }, 30000);
  if (reminderStartupTimer.unref) reminderStartupTimer.unref();
  reminderTimer = setInterval(runEmailRemindersSweep, INTERVAL_MS);
  if (reminderTimer.unref) reminderTimer.unref();
  process.stdout.write('[Job] Started email reminders & plan expiry job (runs every 10 minutes)\n');
}

function stopEmailRemindersJob() {
  if (reminderStartupTimer) {
    clearTimeout(reminderStartupTimer);
    reminderStartupTimer = null;
  }
  if (reminderTimer) {
    clearInterval(reminderTimer);
    reminderTimer = null;
  }
}

module.exports = {
  runEmailRemindersSweep,
  startEmailRemindersJob,
  stopEmailRemindersJob,
};
