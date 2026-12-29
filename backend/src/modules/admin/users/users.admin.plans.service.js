const mongoose = require('mongoose');
const User = require('../../../models/User');
const UserPlan = require('../../../models/UserPlan');
const Plan = require('../../../models/Plan');
const AppError = require('../../../utils/AppError');
const { withEntityLock } = require('../../../lib/entityLock');
const { getSettings } = require('../../../lib/settings');
const { flattenPlanResources, getPlanCoinBonus, addMonthsClamped } = require('../../../lib/planResources');
const { isHourlyMode, roundCoins } = require('../../billing/billing.pricing');
const { roundCurrencyAmount } = require('../../../config/currencies');
const { recordCoinTransaction } = require('../../billing/billing.wallet');
const { clawbackUserCoinsAtomic } = require('../payments/payments.refundHelpers');
const { invalidateUserCaches } = require('../../../utils/userCacheInvalidation');
const { writeAudit } = require('../../../middleware/audit');
const { isValidEntityId, buildIdFilter, formatPublicEntity } = require('../../../utils/publicId');
const { extractAdminActor } = require('../../../utils/controllerHelpers');

const addPlan = async (req, id, { planId, months }) => {
  if (!isValidEntityId(String(id), 'user')) throw new AppError('User not found', 404, 'ERR_USER_NOT_FOUND');
  if (!isValidEntityId(String(planId), 'plan')) throw new AppError('Plan not found', 404, 'ERR_PLAN_NOT_FOUND');

  return withEntityLock(User, id, 'user:mutation', 5000, async (canonUser) => {
    const [settings, user, plan] = await Promise.all([
      getSettings(),
      User.findById(canonUser._id),
      Plan.findOne(buildIdFilter(planId)),
    ]);
    if (!user) throw new AppError('User not found', 404, 'ERR_USER_NOT_FOUND');
    if (!plan) throw new AppError('Plan not found', 404, 'ERR_PLAN_NOT_FOUND');
    if (isHourlyMode(settings)) {
      throw AppError.forbidden('Plans are disabled in Pay-As-You-Go mode', 'ERR_FEATURE_DISABLED_IN_HOURLY_MODE');
    }

    const isLifetime = Boolean(plan.billingOptions?.lifetime);
    const safeMonths = Number(months);
    if (!isLifetime && (!Number.isInteger(safeMonths) || safeMonths < 1 || safeMonths > 120)) {
      throw AppError.badRequest('Months must be an integer between 1 and 120 for non-lifetime plans', 'ERR_INVALID_PAYLOAD');
    }

    const now = new Date();
    const expiresAt = isLifetime ? null : addMonthsClamped(now, safeMonths);
    const flatResources = flattenPlanResources(plan);
    const coinBonus = roundCoins(Math.max(0, getPlanCoinBonus(plan)));

    let createdSubId = null;
    let publicSubId = null;

    const baseCurrency = String(settings?.localization?.currency || 'USD').toUpperCase();
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const [sub] = await UserPlan.create(
          [{
            userId: user._id,
            planId: plan._id,
            purchaseDate: now,
            expiresAt,
            status: 'active',
            billingCycle: isLifetime ? 'lifetime' : 'monthly',
            amount: isLifetime ? plan.pricePerMonth : roundCurrencyAmount(plan.pricePerMonth * safeMonths, baseCurrency),
            currency: baseCurrency,
            resources: flatResources,
            isRenewable: Boolean(plan.billingOptions?.renewable),
            isLifetime,
            benefitsApplied: true,
          }],
          { session }
        );
        createdSubId = sub._id;
        publicSubId = sub.publicId;

        if (coinBonus > 0) {
          const updatedUser = await User.findByIdAndUpdate(
            user._id,
            [{ $set: { coins: { $round: [{ $add: [{ $ifNull: ['$coins', 0] }, coinBonus] }, 6] } } }],
            { returnDocument: 'after', updatePipeline: true, session }
          );
          await recordCoinTransaction({
            userId: user._id,
            type: 'plan_bonus',
            amount: coinBonus,
            balanceAfter: roundCoins(updatedUser?.coins || 0),
            description: `Admin plan grant: ${plan.name}`,
            meta: { planId: plan.publicId, userPlanId: publicSubId },
            session,
          });
        }
      });
    } finally {
      await session.endSession();
    }

    const actor = extractAdminActor(req);
    await writeAudit(req, 'admin.user.plan.add', 'user_plan', publicSubId, {
      targetUserId: user.publicId,
      plan: plan.name,
      planName: plan.name,
      months: isLifetime ? null : safeMonths,
      coinBonus,
      ...actor,
    });

    await invalidateUserCaches(user.publicId);

    const populatedSub = await UserPlan.findById(createdSubId).populate('planId', 'name pricePerMonth pricePerYear publicId').lean();
    const formattedSub = formatPublicEntity(populatedSub, 'userPlan');
    if (formattedSub && formattedSub.planId) {
      formattedSub.planId = formatPublicEntity(formattedSub.planId, 'plan');
    }
    return { plan: formattedSub };
  }, { notFoundCode: 'ERR_USER_NOT_FOUND', errorCode: 'ERR_CONCURRENT_TRANSACTION' });
};

const cancelPlans = async (req, id, planId) => {
  if (!isValidEntityId(String(id), 'user')) throw new AppError('User not found', 404, 'ERR_USER_NOT_FOUND');
  if (!isValidEntityId(String(planId), 'plan')) throw new AppError('Plan not found', 404, 'ERR_PLAN_NOT_FOUND');

  return withEntityLock(User, id, 'user:mutation', 5000, async (canonUser) => {
    const plan = await Plan.findOne(buildIdFilter(planId)).lean();
    if (!plan) throw new AppError('Plan not found', 404, 'ERR_PLAN_NOT_FOUND');

    let cancelledCount = 0;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const subs = await UserPlan.find({ userId: canonUser._id, planId: plan._id, status: 'active' }).session(session);
        if (subs.length === 0) {
          throw new AppError('Active plan not found', 404, 'ERR_PLAN_NOT_FOUND');
        }
        for (const sub of subs) {
          const updated = await UserPlan.findOneAndUpdate(
            { _id: sub._id, status: 'active' },
            { $set: { status: 'cancelled' } },
            { returnDocument: 'before', session }
          );
          if (!updated) continue;
          cancelledCount += 1;
          const coinBonus = roundCoins(Math.max(0, Number(updated.resources?.coins || 0)));
          if (coinBonus > 0) {
            await clawbackUserCoinsAtomic(
              canonUser._id,
              coinBonus,
              `Admin cancelled plan: ${plan.name}`,
              { planId: plan.publicId, userPlanId: updated.publicId },
              session
            );
          }
        }
      });
    } finally {
      await session.endSession();
    }

    const actor = extractAdminActor(req);
    await writeAudit(req, 'admin.user.plan.cancel', 'user_plan', plan.publicId, {
      targetUserId: canonUser.publicId,
      userId: canonUser.publicId,
      planId: plan.publicId,
      instancesCancelled: cancelledCount,
      ...actor,
    });

    await invalidateUserCaches(canonUser.publicId);
    return { ok: true, instancesCancelled: cancelledCount };
  }, { notFoundCode: 'ERR_USER_NOT_FOUND', errorCode: 'ERR_CONCURRENT_TRANSACTION' });
};

const cancelPlanInstance = async (req, id, instanceId) => {
  if (!isValidEntityId(String(id), 'user')) throw new AppError('User not found', 404, 'ERR_USER_NOT_FOUND');
  if (!isValidEntityId(String(instanceId), 'userPlan')) throw new AppError('Active plan instance not found', 404, 'ERR_PLAN_INSTANCE_NOT_FOUND');

  return withEntityLock(User, id, 'user:mutation', 5000, async (canonUser) => {
    let publicSubId = null;
    let planPublicId = null;

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const sub = await UserPlan.findOneAndUpdate(
          { ...buildIdFilter(instanceId), userId: canonUser._id, status: 'active' },
          { $set: { status: 'cancelled' } },
          { returnDocument: 'before', session }
        ).populate('planId', 'publicId name');
        if (!sub) {
          throw new AppError('Active plan instance not found', 404, 'ERR_PLAN_INSTANCE_NOT_FOUND');
        }
        publicSubId = sub.publicId;
        planPublicId = sub.planId?.publicId || null;
        const coinBonus = roundCoins(Math.max(0, Number(sub.resources?.coins || 0)));
        if (coinBonus > 0) {
          await clawbackUserCoinsAtomic(
            canonUser._id,
            coinBonus,
            `Admin cancelled plan instance: ${sub.planId?.name || publicSubId}`,
            { planId: planPublicId, userPlanId: publicSubId },
            session
          );
        }
      });
    } finally {
      await session.endSession();
    }

    const actor = extractAdminActor(req);
    await writeAudit(req, 'admin.user.plan.instance.cancel', 'user_plan', publicSubId, {
      targetUserId: canonUser.publicId,
      userId: canonUser.publicId,
      planId: planPublicId,
      ...actor,
    });

    await invalidateUserCaches(canonUser.publicId);
    return { ok: true };
  }, { notFoundCode: 'ERR_USER_NOT_FOUND', errorCode: 'ERR_CONCURRENT_TRANSACTION' });
};

module.exports = {
  addPlan,
  cancelPlans,
  cancelPlanInstance,
};
