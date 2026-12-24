const crypto = require('crypto');
const User = require('../../models/User');
const EarnSession = require('../../models/EarnSession');
const { getSettings } = require('../../lib/settings');
const { acquireLock, releaseLock } = require('../../lib/redis');
const AppError = require('../../utils/AppError');
const { buildIdFilter } = require('../../utils/publicId');
const { buildLinkvertiseUrl } = require('./earn.linkvertise');
const { startOfUtcDay, clampInt, getEarnConfig } = require('./earn.config');
const { getEarnStatus } = require('./earn.status.service');
const {
  resolveEarnMethod,
  clearEarnStatusCaches,
  claimEarnSession,
} = require('./earn.claim.service');

function buildTargetWithSid(targetUrl, sid) {
  const base =
    targetUrl && typeof targetUrl === 'string' && targetUrl.trim()
      ? targetUrl.trim()
      : `${(process.env.FRONTEND_URL || '').replace(/\/+$/, '')}/earn`;
  return base.includes('?') ? `${base}&lvSid=${sid}` : `${base}?lvSid=${sid}`;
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

  async startSession(userId, method, targetUrl = null) {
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
            if (safeMethod === 'linkvertise' && mCfg.url) {
              out.linkvertise = {
                url: buildLinkvertiseUrl(mCfg.url, buildTargetWithSid(targetUrl, latest.publicId)),
              };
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
      const secret = crypto.randomBytes(16).toString('hex');

      const session = await EarnSession.create({
        userId: user._id,
        method: safeMethod,
        status: 'started',
        rewardCoins: mCfg.coins,
        startedAt: new Date(now),
        availableAt: new Date(avail),
        expiresAt: new Date(exp),
        secret,
      });

      await clearEarnStatusCaches(user);

      const out = { sessionId: session.publicId, status: 'started' };
      if (safeMethod === 'linkvertise' && mCfg.url) {
        out.linkvertise = {
          url: buildLinkvertiseUrl(mCfg.url, buildTargetWithSid(targetUrl, session.publicId)),
        };
      }
      return out;
    } finally {
      await releaseLock(lockKey, lockToken);
    }
  }

  claimSession(userId, method, payload) {
    return claimEarnSession(userId, method, payload);
  }
}

module.exports = new EarnService();
