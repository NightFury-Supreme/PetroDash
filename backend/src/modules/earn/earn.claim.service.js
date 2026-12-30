const mongoose = require('mongoose');
const User = require('../../models/User');
const EarnSession = require('../../models/EarnSession');
const CoinTransaction = require('../../models/CoinTransaction');
const { getSettings } = require('../../lib/settings');
const { deleteCache, acquireLock, releaseLock } = require('../../lib/redis');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const AppError = require('../../utils/AppError');
const { buildIdFilter, isValidEntityId } = require('../../utils/publicId');
const { toSafeString } = require('../../utils/safeFields');
const { TOKEN_OR_HASH_RE, verifyLinkvertiseHash } = require('./earn.linkvertise');
const { startOfUtcDay, getEarnConfig } = require('./earn.config');
const { roundMicroCoins } = require('../billing/billing.pricing');

function resolveEarnMethod(method) {
  const safeMethod = String(method) === 'linkvertise' ? 'linkvertise' : null;
  if (!safeMethod) {
    throw AppError.badRequest('Invalid earn method', 'ERR_EARN_INVALID_METHOD');
  }
  return safeMethod;
}

async function clearEarnStatusCaches(user) {
  await Promise.all([
    deleteCache(`earn:status:${user.publicId}`),
    deleteCache(`earn:status:${user._id}`),
  ]);
}

async function ensureAntiBypassVerified(current, user, antiBypassToken, hash, now) {
  if (!TOKEN_OR_HASH_RE.test(antiBypassToken)) {
    throw AppError.badRequest('Linkvertise is not properly configured', 'ERR_EARN_LV_NOT_CONFIGURED');
  }
  if (current.meta?.lvVerifiedAt) return;
  if (current.status !== 'started') {
    throw AppError.badRequest('Earn session is not active', 'ERR_EARN_SESSION_NOT_ACTIVE');
  }
  const exp = current.expiresAt ? new Date(current.expiresAt) : null;
  if (exp && now >= exp) {
    await EarnSession.updateOne({ _id: current._id, status: 'started' }, { $set: { status: 'expired' } });
    throw AppError.badRequest('Earn session has expired', 'ERR_EARN_EXPIRED');
  }
  const cleanHash = toSafeString(hash).trim();
  if (!TOKEN_OR_HASH_RE.test(cleanHash)) {
    throw AppError.badRequest('Linkvertise verification failed or incomplete', 'ERR_EARN_LV_NOT_VERIFIED');
  }
  const v = await verifyLinkvertiseHash(antiBypassToken, cleanHash);
  if (!v.ok) {
    throw AppError.badRequest('Linkvertise verification failed', 'ERR_EARN_VERIFICATION_FAILED', { reason: v.reason });
  }
  await EarnSession.updateOne(
    { _id: current._id, status: 'started', 'meta.lvVerifiedAt': { $exists: false } },
    { $set: { 'meta.lvVerifiedAt': now } }
  );
  await clearEarnStatusCaches(user);
}

async function claimEarnSession(userId, method, { sessionId, hash }) {
  const safeMethod = resolveEarnMethod(method);
  const cleanSessionId = String(sessionId || '').trim();
  if (!cleanSessionId || !isValidEntityId(cleanSessionId, 'earnSession')) {
    throw AppError.badRequest('Invalid earn sessionId', 'ERR_EARN_INVALID_SESSION');
  }

  const cleanUserId = String(userId || '').trim();
  const user = await User.findOne(buildIdFilter(cleanUserId)).lean();
  if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

  const lockKey = `earn:claim:${user.publicId}`;
  const lockToken = await acquireLock(lockKey, 5000);
  if (!lockToken) {
    throw AppError.tooManyRequests('Reward claim already in progress', 'ERR_EARN_CLAIM_FAILED');
  }

  try {
    const now = new Date();
    const current = await EarnSession.findOne({
      publicId: cleanSessionId,
      userId: user._id,
      method: safeMethod,
    });
    if (!current) throw AppError.notFound('Earn session not found', 'ERR_EARN_SESSION_NOT_FOUND');

    const settings = await getSettings();
    const cfg = getEarnConfig(settings);
    const mCfg = cfg[safeMethod];
    const antiBypassToken = String(cfg.linkvertise?.antiBypassToken || '').trim();
    if (!TOKEN_OR_HASH_RE.test(antiBypassToken)) {
      throw AppError.badRequest('Linkvertise is not properly configured', 'ERR_EARN_LV_NOT_CONFIGURED');
    }

    const preDayStart = startOfUtcDay(now);
    const preTodayCount = await EarnSession.countDocuments({
      userId: user._id,
      method: safeMethod,
      creditedAt: { $gte: preDayStart },
    });
    if (preTodayCount >= Number(mCfg?.maxClaimsPerDay || 0)) {
      throw AppError.badRequest('Daily claim limit reached', 'ERR_EARN_DAILY_LIMIT_REACHED');
    }

    await ensureAntiBypassVerified(current, user, antiBypassToken, hash, now);

    let result = null;
    const txSession = await mongoose.connection.startSession();
    try {
      await txSession.withTransaction(async () => {
        const sess = await EarnSession.findOne({
          publicId: cleanSessionId,
          userId: user._id,
          method: safeMethod,
        }).session(txSession);
        if (!sess) throw AppError.notFound('Earn session was not found', 'ERR_EARN_SESSION_NOT_FOUND');

        const dayStart = startOfUtcDay(now);
        const todayCount = await EarnSession.countDocuments({
          userId: user._id,
          method: safeMethod,
          creditedAt: { $gte: dayStart },
        }).session(txSession);
        if (todayCount >= Number(mCfg?.maxClaimsPerDay || 0)) {
          throw AppError.badRequest('Daily claim limit reached', 'ERR_EARN_DAILY_LIMIT_REACHED');
        }

        if (safeMethod === 'linkvertise' && !sess.meta?.lvVerifiedAt) {
          throw AppError.badRequest('Linkvertise verification failed or incomplete', 'ERR_EARN_LV_NOT_VERIFIED');
        }

        if (sess.status === 'started') {
          const avail = sess.availableAt ? new Date(sess.availableAt) : null;
          const exp = sess.expiresAt ? new Date(sess.expiresAt) : null;
          if (avail && now < avail) {
            throw AppError.badRequest('Earn session is not ready yet', 'ERR_EARN_NOT_READY');
          }
          if (exp && now >= exp) {
            await EarnSession.updateOne(
              { _id: sess._id, status: 'started' },
              { $set: { status: 'expired' } },
              { session: txSession }
            );
            throw AppError.badRequest('Earn session has expired', 'ERR_EARN_EXPIRED');
          }
          await EarnSession.updateOne(
            { _id: sess._id, status: 'started' },
            { $set: { status: 'completed', completedAt: now } },
            { session: txSession }
          );
        }

        if (sess.status === 'expired') throw AppError.badRequest('Earn session has expired', 'ERR_EARN_EXPIRED');

        const locked = await EarnSession.findOneAndUpdate(
          { _id: sess._id, status: 'completed', creditedAt: null },
          { $set: { creditedAt: now } },
          { returnDocument: 'after', session: txSession }
        );
        if (!locked) throw AppError.badRequest('This reward has already been claimed', 'ERR_EARN_ALREADY_CLAIMED');

        const reward = Number(locked.rewardCoins || 0);
        const updatedUser = await User.findOneAndUpdate(
          { _id: user._id },
          [{ $set: { coins: { $round: [{ $add: [{ $ifNull: ['$coins', 0] }, reward] }, 6] } } }],
          { returnDocument: 'after', updatePipeline: true, session: txSession }
        );
        if (!updatedUser) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

        if (reward > 0) {
          await CoinTransaction.create(
            [
              {
                userId: user._id,
                type: 'earn',
                amount: reward,
                balanceAfter: updatedUser.coins,
                description: `Earned via ${method}`,
                meta: { sessionId: locked.publicId },
              },
            ],
            { session: txSession }
          );
        }

        result = {
          ok: true,
          rewardCoins: reward,
          coinsBefore: roundMicroCoins(updatedUser.coins - reward),
          coinsAfter: updatedUser.coins,
          sessionId: locked.publicId,
          method,
        };
      });
    } finally {
      await txSession.endSession();
    }

    await Promise.all([clearEarnStatusCaches(user), invalidateUserCaches(user.publicId)]);
    return result;
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

module.exports = {
  resolveEarnMethod,
  clearEarnStatusCaches,
  claimEarnSession,
};
