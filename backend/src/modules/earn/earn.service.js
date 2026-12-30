const User = require('../../models/User');
const EarnSession = require('../../models/EarnSession');
const { getSettings } = require('../../lib/settings');
const { acquireLock, releaseLock } = require('../../lib/redis');
const AppError = require('../../utils/AppError');
const { buildIdFilter } = require('../../utils/publicId');
const { buildLinkvertiseUrl } = require('./earn.linkvertise');
const {
  startOfUtcDay,
  clampInt,
  getEarnConfig,
  isValidLinkvertiseUrl,
  isLinkvertiseEarnConfigured,
} = require('./earn.config');
const { getEarnStatus } = require('./earn.status.service');
const { resolveEarnMethod, clearEarnStatusCaches, claimEarnSession } = require('./earn.claim.service');
const { claimDiscordJoinReward } = require('./earn.discord.service');

function buildTargetWithSid(sid) {
  const frontendBase = String(process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  if (!isValidLinkvertiseUrl(frontendBase)) {
    throw AppError.badRequest('Linkvertise is not properly configured', 'ERR_EARN_LV_NOT_CONFIGURED');
  }
  const base = `${frontendBase}/earn`;
  return `${base}?lvSid=${encodeURIComponent(sid)}`;
}

class EarnService {
  startOfUtcDay(d = new Date()) {
    return startOfUtcDay(d);
  }

  clampInt(value, min, max, fallback) {
    return clampInt(value, min, max, fallback);
  }

  getEarnConfig(settings) {
    return getEarnConfig(settings);
  }

  getStatus(userId) {
    return getEarnStatus(userId);
  }

  async startSession(userId, method) {
    const safeMethod = resolveEarnMethod(method);
    const cleanUserId = String(userId || '').trim();
    const user = await User.findOne(buildIdFilter(cleanUserId)).lean();
    if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

    const lockKey = `earn:start:${user.publicId}`;
    const lockToken = await acquireLock(lockKey, 5000);
    if (!lockToken) {
      throw AppError.tooManyRequests('Earn session start in progress', 'ERR_EARN_COOLDOWN_ACTIVE');
    }

    try {
      const settings = await getSettings();
      const cfg = this.getEarnConfig(settings);
      const mCfg = cfg[safeMethod];
      if (!mCfg || !mCfg.enabled) {
        throw AppError.badRequest('Earn method is currently disabled', 'ERR_EARN_METHOD_DISABLED');
      }
      if (safeMethod === 'linkvertise' && !isLinkvertiseEarnConfigured(mCfg)) {
        throw AppError.badRequest('Linkvertise is not properly configured', 'ERR_EARN_LV_NOT_CONFIGURED');
      }

      const dayStart = this.startOfUtcDay(new Date());
      const userFilter = { userId: user._id, method: safeMethod };
      const [todayCount, latest] = await Promise.all([
        EarnSession.countDocuments({ ...userFilter, creditedAt: { $gte: dayStart } }),
        EarnSession.findOne(userFilter).sort({ createdAt: -1 }),
      ]);

      const maxDaily = Number(mCfg.maxClaimsPerDay || 0);
      if (todayCount >= maxDaily) {
        throw AppError.badRequest('Daily claim limit reached', 'ERR_EARN_DAILY_LIMIT_REACHED');
      }

      const now = Date.now();
      if (latest) {
        if (latest.status === 'started') {
          const exp = latest.expiresAt ? new Date(latest.expiresAt).getTime() : 0;
          if (now < exp) {
            const out = { sessionId: latest.publicId, status: 'started' };
            if (safeMethod === 'linkvertise') {
              out.linkvertise = { url: buildLinkvertiseUrl(mCfg.url, buildTargetWithSid(latest.publicId)) };
            }
            return out;
          }
        }
        if (latest.status === 'completed' && latest.creditedAt) {
          const cred = new Date(latest.creditedAt).getTime();
          const cool = Number(mCfg.cooldownSeconds || 0) * 1000;
          if (now < cred + cool) {
            throw AppError.badRequest('Cooldown is active. Please wait.', 'ERR_EARN_COOLDOWN_ACTIVE');
          }
        }
      }

      const wait = Number(mCfg.waitSeconds || 0) * 1000;
      const avail = now + wait;
      const exp = avail + 6 * 60 * 60 * 1000;

      const session = await EarnSession.create({
        userId: user._id,
        method: safeMethod,
        status: 'started',
        rewardCoins: mCfg.coins,
        startedAt: new Date(now),
        availableAt: new Date(avail),
        expiresAt: new Date(exp),
      });

      await clearEarnStatusCaches(user);

      const out = { sessionId: session.publicId, status: 'started' };
      if (safeMethod === 'linkvertise') {
        out.linkvertise = { url: buildLinkvertiseUrl(mCfg.url, buildTargetWithSid(session.publicId)) };
      }
      return out;
    } finally {
      await releaseLock(lockKey, lockToken);
    }
  }

  claimSession(userId, method, payload) {
    return claimEarnSession(userId, method, payload);
  }

  claimDiscordJoin(userId, serverId) {
    return claimDiscordJoinReward(userId, serverId);
  }
}

module.exports = new EarnService();
