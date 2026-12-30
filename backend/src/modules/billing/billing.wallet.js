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

async function recordHourlyUsageRollup({ userId, serverId, charged, balanceAfter, description, meta = {}, now = new Date(), session = null }) {
  const hourBucket = now.toISOString().slice(0, 13);
  const delta = -roundCoins(charged);
  const safeDescription = String(description || '').slice(0, 300);
  const filter = {
    userId,
    serverId,
    type: 'server_hourly_charge',
    'meta.isRollup': true,
    'meta.hourBucket': hourBucket,
  };
  const pipeline = [
    {
      $set: {
        publicId: { $ifNull: ['$publicId', generatePublicId('coinTransaction')] },
        userId,
        serverId,
        type: 'server_hourly_charge',
        amount: { $round: [{ $add: [{ $ifNull: ['$amount', 0] }, delta] }, 2] },
        balanceAfter: roundCoins(balanceAfter),
        description: {
          $cond: [
            { $gt: [{ $strLenCP: { $ifNull: ['$description', ''] } }, 0] },
            '$description',
            safeDescription,
          ],
        },
        meta: {
          $mergeObjects: [
            { $ifNull: ['$meta', {}] },
            {
              isRollup: true,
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
  ];
  const baseOpts = { returnDocument: 'after', updatePipeline: true, ...(session ? { session } : {}) };
  try {
    return await CoinTransaction.findOneAndUpdate(filter, pipeline, { ...baseOpts, upsert: true });
  } catch (err) {
    if (err?.code === 11000 && !session) {
      return CoinTransaction.findOneAndUpdate(filter, pipeline, { ...baseOpts, upsert: false });
    }
    throw err;
  }
}

async function debitHourlyUsageAtomic({ userId, amount, serverId, description, meta = {}, now = new Date(), session = null }) {
  const charge = roundCoins(amount);
  const queryOpts = session ? { session } : {};
  if (charge <= 0) {
    const current = await User.findById(userId).select('coins publicId').session(session || null).lean();
    return { ok: true, exhausted: false, charged: 0, balanceAfter: roundCoins(current?.coins || 0) };
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const updatedUser = await User.findOneAndUpdate(
      { _id: userId, coins: { $gte: charge } },
      [{ $set: { coins: { $round: [{ $subtract: [{ $ifNull: ['$coins', 0] }, charge] }, 2] } } }],
      { returnDocument: 'after', updatePipeline: true, ...queryOpts }
    );

    if (updatedUser) {
      const balanceAfter = roundCoins(updatedUser.coins);
      await recordHourlyUsageRollup({ userId, serverId, charged: charge, balanceAfter, description, meta, now, session });
      return { ok: true, exhausted: balanceAfter <= 0, charged: charge, balanceAfter };
    }

    const drainedUser = await User.findOneAndUpdate(
      { _id: userId, coins: { $gt: 0, $lt: charge } },
      [{ $set: { coins: 0 } }],
      { returnDocument: 'before', updatePipeline: true, ...queryOpts }
    );

    if (drainedUser) {
      const partial = roundCoins(drainedUser.coins);
      if (partial > 0) {
        await recordHourlyUsageRollup({ userId, serverId, charged: partial, balanceAfter: 0, description, meta, now, session });
      }
      return { ok: false, exhausted: true, charged: partial, balanceAfter: 0 };
    }

    const current = await User.findById(userId).select('coins').session(session || null).lean();
    if (!current || roundCoins(current.coins || 0) <= 0) {
      return { ok: false, exhausted: true, charged: 0, balanceAfter: 0 };
    }
  }

  const finalCheck = await User.findById(userId).select('coins').session(session || null).lean();
  const bal = roundCoins(finalCheck?.coins || 0);
  if (bal <= 0) {
    return { ok: false, exhausted: true, charged: 0, balanceAfter: 0 };
  }
  throw new Error('Concurrent balance update conflict during hourly debit');
}

module.exports = {
  recordCoinTransaction,
  debitUserCoinsAtomic,
  debitHourlyUsageAtomic,
  creditUserCoinsAtomic,
};
