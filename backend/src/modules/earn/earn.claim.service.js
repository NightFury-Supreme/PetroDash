const mongoose = require('mongoose');
const User = require('../../models/User');
const EarnSession = require('../../models/EarnSession');
const { getSettings } = require('../../lib/settings');
const { deleteCache, acquireLock, releaseLock } = require('../../lib/redis');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const AppError = require('../../utils/AppError');
const { buildIdFilter, isValidEntityId } = require('../../utils/publicId');
const { toSafeString } = require('../../utils/safeFields');
const { verifyLinkvertiseHash } = require('./earn.linkvertise');
const { getEarnConfig } = require('./earn.config');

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

async function ensureAntiBypassVerified(current, antiBypassToken, hash, now) {
  if (!antiBypassToken || current.meta?.lvVerifiedAt) return;
  if (current.status !== 'started') {
    throw AppError.badRequest('Earn session is not active', 'ERR_EARN_SESSION_NOT_ACTIVE');
  }
  const avail = current.availableAt ? new Date(current.availableAt) : null;
  if (avail && now < avail) {
    throw AppError.badRequest('Session is not ready yet', 'ERR_EARN_NOT_READY');
  }
  const cleanHash = toSafeString(hash).trim();
  if (!cleanHash) {
    throw AppError.badRequest('Linkvertise verification failed or incomplete', 'ERR_EARN_LV_NOT_VERIFIED');
  }
  const v = await verifyLinkvertiseHash(antiBypassToken, cleanHash);
  if (!v.ok) {
    throw AppError.badRequest(`Linkvertise verification failed: ${v.reason}`, 'ERR_EARN_VERIFICATION_FAILED');
  }
  await EarnSession.updateOne({ _id: current._id }, { $set: { 'meta.lvVerifiedAt': now } });
}

async function claimEarnSession(userId, method, { sessionId, hash, secret }) {
  const safeMethod = resolveEarnMethod(method);

  const cleanSessionId = String(sessionId || '').trim();
  if (!cleanSessionId || !isValidEntityId(cleanSessionId, 'earnSession')) {
    throw AppError.badRequest('Invalid earn sessionId', 'ERR_EARN_INVALID_SESSION');
  }

  const cleanUserId = String(userId || '').trim();
  const user = await User.findOne(buildIdFilter(cleanUserId)).lean();
  if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

  const lockKey = `earn:claim:${user.publicId}:${cleanSessionId}`;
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
    const antiBypassToken = cfg.linkvertise?.antiBypassToken;

    await ensureAntiBypassVerified(current, antiBypassToken, hash, now);

    let result = null;
    const txSession = await mongoose.connection.startSession();

    try {
      await txSession.withTransaction(async () => {
        const sess = await EarnSession.findOne({
          publicId: cleanSessionId,
          userId: user._id,
          method: safeMethod,
        })
          .select('+secret')
          .session(txSession);
        if (!sess) throw AppError.notFound('Earn session was not found', 'ERR_EARN_SESSION_NOT_FOUND');

        if (safeMethod === 'linkvertise') {
          const latestSettings = await getSettings();
          const latestCfg = getEarnConfig(latestSettings);
          const linkvertiseToken = latestCfg.linkvertise?.antiBypassToken;
          if (linkvertiseToken) {
            if (!sess?.meta?.lvVerifiedAt) {
              throw AppError.badRequest(
                'Linkvertise verification failed or incomplete',
                'ERR_EARN_LV_NOT_VERIFIED'
              );
            }
          } else {
            const provided = secret || '';
            if (!provided || provided !== String(sess.secret || '')) {
              throw AppError.badRequest('Invalid earn session secret', 'ERR_EARN_BAD_SECRET');
            }
          }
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
          buildIdFilter(user.publicId),
          { $inc: { coins: reward } },
          { returnDocument: 'after', session: txSession }
        );
        if (!updatedUser) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

        result = {
          ok: true,
          rewardCoins: reward,
          coinsBefore: updatedUser.coins - reward,
          coinsAfter: updatedUser.coins,
          coins: updatedUser.coins,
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
