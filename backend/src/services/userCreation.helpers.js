const crypto = require('crypto');
const User = require('../models/User');
const { getSettings } = require('../lib/settings');
const { acquireLock, releaseLock, deleteCache } = require('../lib/redis');
const { invalidateUserCaches, invalidateReferralCaches } = require('../utils/userCacheInvalidation');
const { writeAudit } = require('../middleware/audit');
const { logUserActivity } = require('../middleware/userActivity');
const { onCoinsChanged } = require('../modules/billing/billing.coinHooks');
const { roundCoins } = require('../modules/billing/billing.pricing');
const { DEFAULT_REFERRALS } = require('../lib/economyDefaults');
const mongoose = require('mongoose');
const { createPanelUser, findPanelUser, getPanelUser } = require('./pterodactyl');
const AppError = require('../utils/AppError');

async function syncPanelUserId(user, panelId) {
  user.pterodactylUserId = panelId;
  if (typeof user.save === 'function') await user.save();
  else await User.findByIdAndUpdate(user._id, { pterodactylUserId: panelId });
  await deleteCache(`user:${user.publicId}:profile`);
  await deleteCache(`user:${user.publicId}:panel`);
}

function isTransientPanelError(err) {
  const status = err?.response?.status;
  return Boolean(
    (err?.isAxiosError && (!err.response || (status >= 500 && status < 600))) ||
    ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNABORTED'].includes(err?.code)
  );
}

async function setReferrer(user, ref) {
  if (!ref || typeof ref !== 'string') return;
  try {
    const cleanRef = ref.trim().toUpperCase().replace(/[^A-Z0-9-_]/g, '').slice(0, 32);
    if (!cleanRef) return;
    const referrer = await User.findOne({ referralCode: cleanRef }).select('_id publicId').lean();
    if (!referrer || referrer.publicId === user.publicId) return;
    await User.updateOne({ _id: user._id }, { $set: { referredBy: referrer._id } });
    user.referredBy = referrer._id;
    await invalidateReferralCaches(referrer.publicId);
  } catch (err) {
    if (err.name === 'MongoNetworkError' || err.name === 'MongooseServerSelectionError') throw err;
    process.stderr.write(`[UserCreation] setReferrer failed for ${user.publicId}: ${err?.message || err}\n`);
  }
}

async function grantReferralRewards(user) {
  if (!user || !user.referredBy || user.referralRewardReceived) return;
  const lockKey = `lock:referral:${user.publicId}`;
  const lockToken = await acquireLock(lockKey, 5000);
  if (!lockToken) return;

  try {
    const referrer = await User.findById(user.referredBy).lean();
    if (!referrer) return;
    const settings = await getSettings();
    const referrerCoins = roundCoins(Number(settings?.referrals?.referrerCoins ?? Number(process.env.REFERRAL_REWARD_COINS || DEFAULT_REFERRALS.referrerCoins)));
    const referredCoins = roundCoins(Number(settings?.referrals?.referredCoins ?? Number(process.env.REFERRAL_REFERRED_COINS || DEFAULT_REFERRALS.referredCoins)));

    let txOutcome = null;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const updatedUser = await User.findOneAndUpdate(
          { _id: user._id, referralRewardReceived: { $ne: true } },
          [{ $set: { referralRewardReceived: true, coins: { $round: [{ $add: [{ $ifNull: ['$coins', 0] }, referredCoins] }, 2] } } }],
          { returnDocument: 'after', updatePipeline: true, session }
        );
        if (!updatedUser) {
          txOutcome = null;
          return;
        }
        const updatedReferrer = await User.findOneAndUpdate(
          { _id: referrer._id },
          [{
            $set: {
              'referralStats.referredCount': { $add: [{ $ifNull: ['$referralStats.referredCount', 0] }, 1] },
              'referralStats.coinsEarned': { $round: [{ $add: [{ $ifNull: ['$referralStats.coinsEarned', 0] }, referrerCoins] }, 2] },
              coins: { $round: [{ $add: [{ $ifNull: ['$coins', 0] }, referrerCoins] }, 2] },
            },
          }],
          { returnDocument: 'after', updatePipeline: true, session }
        );
        txOutcome = {
          referredBalance: roundCoins(updatedUser.coins),
          referrerBalance: roundCoins(updatedReferrer?.coins ?? (Number(referrer.coins || 0) + referrerCoins)),
        };
      });
    } finally {
      await session.endSession();
    }

    if (!txOutcome) return;
    user.referralRewardReceived = true;
    user.coins = txOutcome.referredBalance;
    const refId = referrer.publicId;
    const uId = user.publicId;
    await Promise.allSettled([invalidateReferralCaches(refId), invalidateUserCaches(refId), invalidateUserCaches(uId)]);

    const referredChanges = { coins: { old: roundCoins(txOutcome.referredBalance - referredCoins), new: txOutcome.referredBalance } };
    const referrerChanges = { coins: { old: roundCoins(txOutcome.referrerBalance - referrerCoins), new: txOutcome.referrerBalance } };
    await writeAudit(uId, 'referral.reward.referred', 'referral', refId, { referrerId: refId, coinsAdded: referredCoins, changes: referredChanges });
    await logUserActivity(null, 'referral.reward.referred', { referrerId: refId, coinsAdded: referredCoins, changes: referredChanges }, uId);
    await writeAudit(refId, 'referral.reward.referrer', 'referral', uId, {
      referredUserId: uId,
      referredUsername: user.username,
      coinsAdded: referrerCoins,
      changes: referrerChanges,
    });
    await logUserActivity(null, 'referral.reward.referrer', { referredUserId: uId, referredUsername: user.username, coinsAdded: referrerCoins, changes: referrerChanges }, refId);
    await onCoinsChanged({ userId: user._id, delta: referredCoins, balanceAfter: txOutcome.referredBalance, type: 'referral', description: 'Referral signup bonus', meta: { referrerId: refId } });
    await onCoinsChanged({ userId: referrer._id, delta: referrerCoins, balanceAfter: txOutcome.referrerBalance, type: 'referral', description: `Referred ${user.username}`, meta: { referredUserId: uId } });
  } catch (err) {
    if (err.name === 'MongoNetworkError' || err.name === 'MongooseServerSelectionError') throw err;
    process.stderr.write(`[UserCreation] grantReferralRewards failed for ${user.publicId}: ${err?.message || err}\n`);
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

async function createPterodactylUser(user, password) {
  if (!user) return null;
  if (user.pterodactylUserId) {
    try {
      const existing = await getPanelUser(user.pterodactylUserId);
      if (existing?.id) return existing;
    } catch (err) {
      if (err?.response?.status !== 404 && isTransientPanelError(err)) {
        throw AppError.serviceUnavailable('Pterodactyl panel is currently unreachable', 'ERR_PANEL_UNREACHABLE');
      }
    }
  }
  try {
    const existing = await findPanelUser(user.email, user.username);
    if (existing?.id) {
      await syncPanelUserId(user, existing.id);
      return existing;
    }
  } catch (err) {
    if (isTransientPanelError(err)) {
      throw AppError.serviceUnavailable('Pterodactyl panel is currently unreachable', 'ERR_PANEL_UNREACHABLE');
    }
  }
  try {
    const panelPassword = password || `${crypto.randomBytes(8).toString('hex')}A1!`;
    const firstName = (user.firstName && String(user.firstName).trim()) || user.username || 'User';
    const lastName = (user.lastName && String(user.lastName).trim()) || 'Member';
    const panelUser = await createPanelUser({
      email: user.email,
      username: user.username,
      firstName,
      lastName,
      password: panelPassword,
    });
    if (panelUser?.id) {
      await syncPanelUserId(user, panelUser.id);
      return panelUser;
    }
  } catch (error) {
    if (error?.response?.status === 422) {
      const recovered = await findPanelUser(user.email, user.username);
      if (recovered?.id) {
        await syncPanelUserId(user, recovered.id);
        return recovered;
      }
    }
    if (isTransientPanelError(error)) {
      throw AppError.serviceUnavailable('Pterodactyl panel is currently unreachable', 'ERR_PANEL_UNREACHABLE');
    }
    throw error;
  }
  return null;
}

module.exports = { setReferrer, grantReferralRewards, createPterodactylUser };
