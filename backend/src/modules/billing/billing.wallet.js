const User = require('../../models/User');
const CoinTransaction = require('../../models/CoinTransaction');
const { generatePublicId } = require('../../utils/publicId');
const { roundCoins } = require('./billing.pricing');

async function recordCoinTransaction({
  userId,
  serverId = null,
  type,
  amount,
  balanceAfter,
  description = '',
  meta = {},
  session = null,
}) {
  const payload = {
    userId,
    serverId: serverId || null,
    type,
    amount: roundCoins(amount),
    balanceAfter: roundCoins(balanceAfter),
    description: String(description || '').slice(0, 300),
    meta: meta || {},
  };
  if (session) {
    const docs = await CoinTransaction.create([payload], { session });
    return docs[0];
  }
  return CoinTransaction.create(payload);
}

async function debitUserCoinsAtomic({
  userId,
  amount,
  type,
  serverId = null,
  description = '',
  meta = {},
  session = null,
}) {
  const charge = roundCoins(amount);
  if (charge <= 0) {
    const current = await User.findById(userId).select('coins publicId').session(session || null).lean();
    return { ok: true, charged: 0, balanceAfter: roundCoins(current?.coins || 0), user: current };
  }

  const options = { returnDocument: 'after', updatePipeline: true };
  if (session) options.session = session;

  const updatedUser = await User.findOneAndUpdate(
    { _id: userId, coins: { $gte: charge } },
    [
      {
        $set: {
          coins: {
            $round: [{ $subtract: [{ $ifNull: ['$coins', 0] }, charge] }, 2],
          },
        },
      },
    ],
    options
  );

  if (!updatedUser) {
    return { ok: false, charged: 0, balanceAfter: null, user: null };
  }

  const balanceAfter = roundCoins(updatedUser.coins);
  const tx = await recordCoinTransaction({
    userId,
    serverId,
    type,
    amount: -charge,
    balanceAfter,
    description,
    meta,
    session,
  });

  return { ok: true, charged: charge, balanceAfter, user: updatedUser, transaction: tx };
}

async function creditUserCoinsAtomic({
  userId,
  amount,
  type,
  serverId = null,
  description = '',
  meta = {},
  session = null,
}) {
  const credit = roundCoins(amount);
  if (credit <= 0) {
    const current = await User.findById(userId).select('coins publicId').session(session || null).lean();
    return { ok: true, credited: 0, balanceAfter: roundCoins(current?.coins || 0), user: current };
  }

  const options = { returnDocument: 'after', updatePipeline: true };
  if (session) options.session = session;

  const updatedUser = await User.findOneAndUpdate(
    { _id: userId },
    [
      {
        $set: {
          coins: {
            $round: [{ $add: [{ $ifNull: ['$coins', 0] }, credit] }, 2],
          },
        },
      },
    ],
    options
  );

  if (!updatedUser) {
    return { ok: false, credited: 0, balanceAfter: null, user: null };
  }

  const balanceAfter = roundCoins(updatedUser.coins);
  const tx = await recordCoinTransaction({
    userId,
    serverId,
    type,
    amount: credit,
    balanceAfter,
    description,
    meta,
    session,
  });

  return { ok: true, credited: credit, balanceAfter, user: updatedUser, transaction: tx };
}

async function recordHourlyUsageRollup({ userId, serverId, charged, balanceAfter, description, meta = {}, now = new Date() }) {
  const hourBucket = now.toISOString().slice(0, 13);
  const delta = -roundCoins(charged);
  const existing = await CoinTransaction.findOneAndUpdate(
    { userId, serverId, type: 'server_hourly_charge', 'meta.hourBucket': hourBucket },
    [
      {
        $set: {
          publicId: { $ifNull: ['$publicId', generatePublicId('coinTransaction')] },
          userId,
          serverId,
          type: 'server_hourly_charge',
          amount: { $round: [{ $add: [{ $ifNull: ['$amount', 0] }, delta] }, 2] },
          balanceAfter: roundCoins(balanceAfter),
          description: String(description || '').slice(0, 300),
          meta: {
            $mergeObjects: [
              { $ifNull: ['$meta', {}] },
              {
                hourBucket,
                serverPublicId: meta.serverPublicId || null,
                hourlyRate: meta.hourlyRate,
                lastChargedAt: now,
              },
            ],
          },
          createdAt: { $ifNull: ['$createdAt', now] },
          updatedAt: now,
        },
      },
    ],
    { returnDocument: 'after', upsert: true, updatePipeline: true }
  );
  return existing;
}

async function debitHourlyUsageAtomic({ userId, amount, serverId, description, meta = {}, now = new Date() }) {
  const charge = roundCoins(amount);
  if (charge <= 0) {
    const current = await User.findById(userId).select('coins publicId').lean();
    return { ok: true, exhausted: false, charged: 0, balanceAfter: roundCoins(current?.coins || 0) };
  }

  const updatedUser = await User.findOneAndUpdate(
    { _id: userId, coins: { $gte: charge } },
    [{ $set: { coins: { $round: [{ $subtract: [{ $ifNull: ['$coins', 0] }, charge] }, 2] } } }],
    { returnDocument: 'after', updatePipeline: true }
  );

  if (updatedUser) {
    const balanceAfter = roundCoins(updatedUser.coins);
    await recordHourlyUsageRollup({ userId, serverId, charged: charge, balanceAfter, description, meta, now });
    return { ok: true, exhausted: balanceAfter <= 0, charged: charge, balanceAfter };
  }

  const drainedUser = await User.findOneAndUpdate(
    { _id: userId, coins: { $gt: 0 } },
    [{ $set: { coins: 0 } }],
    { returnDocument: 'before', updatePipeline: true }
  );

  const partial = drainedUser ? roundCoins(drainedUser.coins) : 0;
  if (partial > 0) {
    await recordHourlyUsageRollup({ userId, serverId, charged: partial, balanceAfter: 0, description, meta, now });
  }
  return { ok: false, exhausted: true, charged: partial, balanceAfter: 0 };
}

module.exports = {
  recordCoinTransaction,
  debitUserCoinsAtomic,
  debitHourlyUsageAtomic,
  creditUserCoinsAtomic,
};
