const User = require('../../models/User');
const EarnSession = require('../../models/EarnSession');
const { getSettings } = require('../../lib/settings');
const { getCache, setCache } = require('../../lib/redis');
const AppError = require('../../utils/AppError');
const { buildIdFilter } = require('../../utils/publicId');
const { METHOD_KEYS } = require('./earn.schema');
const { startOfUtcDay, getEarnConfig, isLinkvertiseEarnConfigured, isDiscordEarnConfigured } = require('./earn.config');
const { computeDiscordServersStatus } = require('./earn.discord.service');

function computeMethodStatus(method, methodCfg, session, todayClaims, dayStart, now) {
  let state = 'ready';
  let retryAfterSeconds = 0;
  let availableAt = null;
  let cooldownUntil = null;
  const maxDaily = Number(methodCfg.maxClaimsPerDay || 0);
  const remainingToday = Math.max(0, maxDaily - todayClaims);

  if (remainingToday <= 0) {
    state = 'limit_reached';
    cooldownUntil = new Date(dayStart.getTime() + 86400000).toISOString();
  } else if (session) {
    if (session.status === 'started') {
      const avail = session.availableAt ? new Date(session.availableAt).getTime() : 0;
      const exp = session.expiresAt ? new Date(session.expiresAt).getTime() : 0;

      if (now < avail) {
        state = 'waiting';
        retryAfterSeconds = Math.ceil((avail - now) / 1000);
        availableAt = new Date(avail).toISOString();
      } else if (now < exp) {
        const isVerified = Boolean(session.meta?.lvVerifiedAt);
        state = method === 'linkvertise' && !isVerified ? 'in_progress' : 'claimable';
        availableAt = new Date(avail).toISOString();
      } else {
        state = 'ready';
      }
    } else if (session.status === 'completed') {
      const cred = session.creditedAt ? new Date(session.creditedAt).getTime() : 0;
      const cool = Number(methodCfg.cooldownSeconds || 0) * 1000;
      if (cred > 0 && cool > 0) {
        const nextTime = cred + cool;
        if (now < nextTime) {
          state = 'cooldown';
          retryAfterSeconds = Math.ceil((nextTime - now) / 1000);
          cooldownUntil = new Date(nextTime).toISOString();
        }
      }
    }
  }

  return {
    state,
    sessionId:
      state === 'waiting' || state === 'in_progress' || state === 'claimable'
        ? session?.publicId || null
        : null,
    retryAfterSeconds: Math.max(0, retryAfterSeconds),
    availableAt,
    cooldownUntil,
    remainingToday,
    maxDaily,
    todayClaims,
  };
}

async function getEarnStatus(userId) {
  const cacheKey = `earn:status:${userId}`;
  const cached = await getCache(cacheKey);
  if (cached) return cached;

  const [settings, user] = await Promise.all([
    getSettings(),
    User.findOne(buildIdFilter(userId)).lean(),
  ]);

  if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

  const cfg = getEarnConfig(settings) || {};
  const { antiBypassToken: _token, ...cleanLinkvertise } = cfg.linkvertise || {};
  const lvConfigured = isLinkvertiseEarnConfigured(cfg.linkvertise);
  const enabledDiscordServers = (cfg.discordServers || []).filter((s) => s.enabled);
  const publicCfg = {
    ...(cfg.linkvertise
      ? {
        linkvertise: {
          ...cleanLinkvertise,
          enabled: Boolean(cleanLinkvertise.enabled && lvConfigured),
          configured: lvConfigured,
        },
      }
      : {}),
    discordServers: enabledDiscordServers.map((s) => ({
      id: s.id,
      name: s.name || '',
      enabled: true,
      coins: Number(s.coins || 0),
      inviteUrl: s.inviteUrl || '',
      iconUrl: s.iconUrl || '',
      configured: isDiscordEarnConfigured(s),
    })),
  };

  const dayStart = startOfUtcDay(new Date());
  const userQuery = user._id;

  const [linkvertiseToday, sessions, discordStatusMap] = await Promise.all([
    EarnSession.countDocuments({
      userId: userQuery,
      method: 'linkvertise',
      creditedAt: { $gte: dayStart },
    }),
    EarnSession.find({ userId: userQuery, method: { $in: METHOD_KEYS } })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    computeDiscordServersStatus(user, enabledDiscordServers),
  ]);

  const todayByMethod = { linkvertise: linkvertiseToday };
  const latestByMethod = {};
  for (const s of sessions) {
    if (!latestByMethod[s.method]) latestByMethod[s.method] = s;
  }

  const now = Date.now();
  const status = {};
  for (const method of METHOD_KEYS) {
    status[method] = computeMethodStatus(
      method,
      cfg[method] || {},
      latestByMethod[method] || null,
      Number(todayByMethod[method] || 0),
      dayStart,
      now
    );
  }
  status.discordServers = discordStatusMap;

  const out = { config: publicCfg, status, userCoins: Number(user.coins || 0) };
  await setCache(cacheKey, out, 15);
  return out;
}

module.exports = { getEarnStatus };
