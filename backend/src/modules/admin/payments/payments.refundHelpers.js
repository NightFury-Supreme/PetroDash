const mongoose = require('mongoose');
const User = require('../../../models/User');
const UserPlan = require('../../../models/UserPlan');
const { getPlanCoinBonus } = require('../../../lib/planResources');
const { roundCoins } = require('../../billing/billing.pricing');
const { recordCoinTransaction } = require('../../billing/billing.wallet');

async function clawbackUserCoinsAtomic(userId, amount, description, meta, session = null) {
  const targetAmount = roundCoins(Math.max(0, Number(amount || 0)));
  if (targetAmount <= 0 || !userId) return { oldCoins: 0, newCoins: 0, deducted: 0 };

  const options = { returnDocument: 'before', updatePipeline: true };
  if (session) options.session = session;

  const beforeUser = await User.findByIdAndUpdate(
    userId,
    [{ $set: { coins: { $max: [0, { $round: [{ $subtract: [{ $ifNull: ['$coins', 0] }, targetAmount] }, 2] }] } } }],
    options
  );
  if (!beforeUser) return { oldCoins: 0, newCoins: 0, deducted: 0 };

  const oldCoins = roundCoins(Number(beforeUser.coins || 0));
  const newCoins = roundCoins(Math.max(0, oldCoins - targetAmount));
  const deducted = roundCoins(oldCoins - newCoins);

  if (deducted > 0) {
    await recordCoinTransaction({
      userId,
      type: 'refund',
      amount: -deducted,
      balanceAfter: newCoins,
      description,
      meta: { ...meta, requestedClawback: targetAmount },
      session,
    });
  }

  return { oldCoins, newCoins, deducted };
}

async function clawbackCreditTopUpRefund(payment, user, changes) {
  const creditAmount = roundCoins(Number(payment.meta?.creditsToCredit || 0));
  const userId = user?._id || user;
  if (creditAmount <= 0 || !userId) return;

  const { oldCoins, newCoins } = await clawbackUserCoinsAtomic(
    userId,
    creditAmount,
    `Refund: credit top-up (${Number(payment.amount || 0).toFixed(2)} ${payment.currency})`,
    { paymentId: payment.publicId }
  );
  changes.coins = { old: oldCoins, new: newCoins };
}

async function clawbackPlanRefund(payment, changes) {
  const plan = payment.planId;
  const userId = payment.userId?._id || payment.userId;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      let coinClawback = 0;
      if (plan && userId) {
        coinClawback = plan.type === 'coins'
          ? Number(plan.coinsAmount || 0)
          : getPlanCoinBonus(plan);
      }

      if (plan?._id && userId) {
        const metaUserPlanId = payment.meta?.userPlanId;
        const filter = metaUserPlanId
          ? { publicId: metaUserPlanId, userId, status: 'active' }
          : { userId, planId: plan._id, amount: payment.amount, status: 'active' };
        const cancelled = await UserPlan.findOneAndUpdate(
          filter,
          { $set: { status: 'cancelled' } },
          { sort: { purchaseDate: -1 }, returnDocument: 'before', session }
        );
        if (cancelled?.resources && cancelled.resources.coins !== undefined && cancelled.resources.coins !== null) {
          coinClawback = Number(cancelled.resources.coins || 0);
        }
      }

      if (coinClawback > 0 && userId) {
        const { oldCoins, newCoins } = await clawbackUserCoinsAtomic(
          userId,
          coinClawback,
          `Refund: plan ${plan?.name || payment.publicId}`,
          { paymentId: payment.publicId },
          session
        );
        changes.coins = { old: oldCoins, new: newCoins };
      }
    });
  } finally {
    await session.endSession();
  }
}

module.exports = {
  clawbackUserCoinsAtomic,
  clawbackCreditTopUpRefund,
  clawbackPlanRefund,
};
