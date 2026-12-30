const crypto = require('crypto');
const User = require('../../models/User');
const { getSettings } = require('../../lib/settings');
const { DEFAULT_REFERRALS } = require('../../lib/economyDefaults');
const { getOrSetCache, acquireLock, releaseLock } = require('../../lib/redis');
const { getCacheVersion, getCacheVersions } = require('../../utils/cacheVersion');
const { invalidateUserCaches, invalidateReferralCaches } = require('../../utils/userCacheInvalidation');
const { isValidPublicId, buildIdFilter } = require('../../utils/publicId');
const AppError = require('../../utils/AppError');

function generateCode() {
  return (crypto.randomBytes(4).toString('hex') + Date.now().toString(36).slice(-4)).toUpperCase();
}

function maskName(name) {
  if (!name) return '';
  return name.split(' ').map((p) => (p.length <= 1 ? p : `${p[0]}***`)).join(' ');
}

function maskEmail(email) {
  if (!email || !email.includes('@')) return email;
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const maskedLocal = local.length <= 1 ? '****' : `${local[0]}****`;
  const domainParts = domain.split('.');
  const firstLabel = domainParts[0] || '';
  const maskedFirst = firstLabel ? `${firstLabel[0]}****` : '****';
  const rest = domainParts.slice(1).join('.');
  return `${maskedLocal}@${rest ? `${maskedFirst}.${rest}` : maskedFirst}`;
}

class ReferralsService {
  async getReferralStats(userId) {
    let publicUserId = isValidPublicId(String(userId || ''), 'user') ? String(userId) : null;
    let prefetchedUser = null;
    if (!publicUserId) {
      prefetchedUser = await User.findOne(buildIdFilter(userId)).select('_id publicId referralCode referralStats').lean();
      if (!prefetchedUser) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
      publicUserId = prefetchedUser.publicId;
    }

    const [globalRefVer, userRefVer] = await getCacheVersions(['referrals:global', `referrals:${publicUserId}`]);
    const cacheKey = `referrals:stats:${publicUserId}:v${globalRefVer}:${userRefVer}`;
    return getOrSetCache(cacheKey, async () => {
      const user = prefetchedUser || await User.findOne(buildIdFilter(publicUserId)).select('_id publicId referralCode referralStats').lean();
      if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
      let currentCode = user.referralCode;
      if (!currentCode) {
        let assigned = null;
        for (let i = 0; i < 8; i += 1) {
          const candidate = generateCode();
          try {
            const upd = await User.updateOne({ _id: user._id, referralCode: { $in: [null, ''] } }, { $set: { referralCode: candidate } });
            if (upd.modifiedCount === 1) {
              assigned = candidate;
              break;
            }
            const existing = await User.findById(user._id).select('referralCode').lean();
            if (existing?.referralCode) {
              assigned = existing.referralCode;
              break;
            }
          } catch (updErr) {
            if (updErr && updErr.code === 11000) {
              continue;
            }
            throw updErr;
          }
        }
        if (!assigned) {
          const fresh = await User.findById(user._id).select('referralCode').lean();
          assigned = fresh?.referralCode || null;
        }
        if (!assigned) {
          throw AppError.internal('Failed to generate unique referral code', 'ERR_INTERNAL_SERVER');
        }
        currentCode = assigned;
      }

      const base = (process.env.FRONTEND_URL || '').replace(/\/$/, '');
      const link = base ? `${base}/join/${encodeURIComponent(currentCode)}` : `/join/${encodeURIComponent(currentCode)}`;
      const stats = user.referralStats || { referredCount: 0, coinsEarned: 0 };

      const s = await getSettings();
      const minInvites = Number(s?.referrals?.customCodeMinInvites ?? DEFAULT_REFERRALS.customCodeMinInvites);
      const referrerCoins = Number(s?.referrals?.referrerCoins ?? DEFAULT_REFERRALS.referrerCoins);
      const referredCoins = Number(s?.referrals?.referredCoins ?? DEFAULT_REFERRALS.referredCoins);
      const canCustomize = Number(stats.referredCount || 0) >= minInvites;

      return {
        code: currentCode,
        link,
        referredCount: Number(stats.referredCount || 0),
        coinsEarned: Number(stats.coinsEarned || 0),
        canCustomize,
        referrerCoins,
        referredCoins,
        minInvites,
      };
    }, 60);
  }

  async getReferredUsersList(userId, { page, limit }) {
    let publicUserId = isValidPublicId(String(userId || ''), 'user') ? String(userId) : null;
    let prefetchedUser = null;
    if (!publicUserId) {
      prefetchedUser = await User.findOne(buildIdFilter(userId)).select('_id publicId').lean();
      if (!prefetchedUser) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
      publicUserId = prefetchedUser.publicId;
    }

    const userRefVer = await getCacheVersion(`referrals:${publicUserId}`);
    const cacheKey = `referrals:list:${publicUserId}:v${userRefVer}:${page}:${limit}`;
    return getOrSetCache(cacheKey, async () => {
      const user = prefetchedUser || await User.findOne(buildIdFilter(publicUserId)).select('_id publicId').lean();
      if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
      const skip = (page - 1) * limit;
      const [users, total, s] = await Promise.all([
        User.find({ referredBy: user._id })
          .select('firstName lastName username email createdAt referralRewardReceived')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        User.countDocuments({ referredBy: user._id }),
        getSettings(),
      ]);

      const referrerCoins = Number(s?.referrals?.referrerCoins ?? DEFAULT_REFERRALS.referrerCoins);
      const data = users.map((u) => {
        const rawName = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.username || 'Unknown User';
        const createdDate = new Date(u.createdAt);
        return {
          name: maskName(rawName),
          email: maskEmail(u.email),
          joinedAt: createdDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          joinedAtIso: createdDate.toISOString(),
          reward: u.referralRewardReceived ? referrerCoins : 0,
          status: u.referralRewardReceived ? 'Earned' : 'Pending',
          statusKey: u.referralRewardReceived ? 'earned' : 'pending',
        };
      });

      return { users: data, total };
    }, 60);
  }

  async setCustomCode(userId, desiredCode) {
    const desired = desiredCode.trim().toUpperCase();
    const user = await User.findOne(buildIdFilter(userId)).select('referralCode referralStats publicId');
    if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

    const s = await getSettings();
    const minInvites = Number(s?.referrals?.customCodeMinInvites ?? DEFAULT_REFERRALS.customCodeMinInvites);
    const currentCount = Number(user.referralStats?.referredCount || 0);
    if (currentCount < minInvites) throw AppError.forbidden('Not eligible to set custom code', 'ERR_NOT_ELIGIBLE');

    const existsFast = await User.findOne({ referralCode: desired }).select('publicId').lean();
    if (existsFast && existsFast.publicId !== user.publicId) {
      throw AppError.conflict('Code already in use', 'ERR_CODE_IN_USE');
    }

    const lockKey = `referral:code:${desired}`;
    const lockToken = await acquireLock(lockKey, 5000);
    if (!lockToken) {
      throw AppError.conflict('Operation in progress, please wait', 'ERR_CONCURRENT_TRANSACTION');
    }

    try {
      const existsInLock = await User.findOne({ referralCode: desired }).select('publicId').lean();
      if (existsInLock && existsInLock.publicId !== user.publicId) {
        throw AppError.conflict('Code already in use', 'ERR_CODE_IN_USE');
      }

      const oldCode = user.referralCode;
      user.referralCode = desired;
      try {
        await user.save();
      } catch (saveError) {
        if (saveError.code === 11000) throw AppError.conflict('Code already in use', 'ERR_CODE_IN_USE');
        throw saveError;
      }

      await Promise.allSettled([
        invalidateReferralCaches(user.publicId),
        invalidateUserCaches(user.publicId),
      ]);
      return { code: user.referralCode, oldCode };
    } finally {
      await releaseLock(lockKey, lockToken);
    }
  }
}

module.exports = new ReferralsService();
