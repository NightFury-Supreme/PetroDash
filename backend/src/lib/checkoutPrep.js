const Plan = require('../models/Plan');
const UserPlan = require('../models/UserPlan');
const { getSettings } = require('./settings');
const couponService = require('../modules/coupon/coupon.service');
const { getBillingConfig, computeTopUpCredits, roundCoins } = require('../modules/billing/billing.pricing');
const { activePlanFilter } = require('../modules/billing/billing.renewal');
const { isValidEntityId, buildIdFilter } = require('../utils/publicId');
const AppError = require('../utils/AppError');
const { calcPrice, assertPlanCheckoutAllowed } = require('../routes/paypalUtils');

const VALID_BILLING_CYCLES = ['monthly', 'quarterly', 'semi-annual', 'annual', 'lifetime'];

function buildUserSnapshot(req, userDoc) {
  return {
    publicId: userDoc.publicId || req.user?.publicId || '',
    username: userDoc.username || req.user?.username || '',
    email: userDoc.email || '',
    firstName: userDoc.firstName || '',
    lastName: userDoc.lastName || '',
  };
}

async function preparePlanCheckout(req, { userDoc, planId, billingCycle = 'monthly', couponCode }) {
  if (!isValidEntityId(planId, 'plan')) throw AppError.badRequest('Invalid plan ID format', 'ERR_INVALID_ID');
  await assertPlanCheckoutAllowed(userDoc._id);
  if (!VALID_BILLING_CYCLES.includes(billingCycle)) throw AppError.badRequest('Invalid billing cycle', 'ERR_INVALID_CYCLE');

  const plan = await Plan.findOne(buildIdFilter(planId)).lean();
  if (!plan) throw AppError.notFound('Plan not found', 'ERR_PLAN_NOT_FOUND');
  if (!plan.enabled) throw AppError.badRequest('Plan is not available', 'ERR_PLAN_UNAVAILABLE');

  const now = new Date();
  if (plan.availableAt && now < new Date(plan.availableAt)) throw AppError.badRequest('Plan not yet available', 'ERR_PLAN_UNAVAILABLE');
  if (plan.availableUntil && now > new Date(plan.availableUntil)) throw AppError.badRequest('Plan no longer available', 'ERR_PLAN_EXPIRED');

  const activeCond = activePlanFilter(now);
  if (plan.stock > 0) {
    const purchasedCount = await UserPlan.countDocuments({ planId: plan._id, ...activeCond });
    if (purchasedCount >= plan.stock) throw AppError.badRequest('Plan is out of stock', 'ERR_OUT_OF_STOCK');
  }
  if (plan.limitPerCustomer > 0) {
    const userPurchases = await UserPlan.countDocuments({ userId: userDoc._id, planId: plan._id, ...activeCond });
    if (userPurchases >= plan.limitPerCustomer) throw AppError.badRequest('You have reached the purchase limit for this plan', 'ERR_LIMIT_REACHED');
  }

  if (plan.billingOptions?.lifetime) {
    if (billingCycle !== 'lifetime') throw AppError.badRequest('Lifetime plans use lifetime billing cycle', 'ERR_INVALID_CYCLE');
  } else if (plan.availableBillingCycles && !plan.availableBillingCycles.includes(billingCycle)) {
    throw AppError.badRequest('Billing cycle not available for this plan', 'ERR_INVALID_CYCLE');
  }

  const basePrice = roundCoins(calcPrice(plan, billingCycle));
  let discountAmount = 0;
  let normalizedCouponCode = null;
  if (couponCode && typeof couponCode === 'string' && couponCode.trim()) {
    const validated = await couponService.validateCoupon(couponCode, plan.publicId, billingCycle);
    const couponType = validated?.coupon?.type;
    const couponValue = Number(validated?.coupon?.value);
    if (!Number.isFinite(couponValue) || couponValue < 0 || (couponType !== 'percentage' && couponType !== 'fixed')) {
      throw AppError.badRequest('Invalid coupon configuration', 'ERR_INVALID_COUPON');
    }
    normalizedCouponCode = validated.coupon.code;
    discountAmount = roundCoins(Number(validated.discountAmount || 0));
  }
  const finalPrice = roundCoins(Math.max(0, basePrice - discountAmount));
  const userSnapshot = buildUserSnapshot(req, userDoc);

  return {
    plan,
    billingCycle,
    basePrice,
    discountAmount,
    finalPrice,
    couponCode: normalizedCouponCode,
    userSnapshot,
  };
}

async function prepareTopUpCheckout(req, { userDoc, topUpAmount, couponCode = null }) {
  const settings = await getSettings();
  const billingConfig = getBillingConfig(settings);
  if (billingConfig.mode !== 'hourly') {
    throw AppError.forbidden('Credit top-up is only available in Pay-As-You-Go mode', 'ERR_FEATURE_DISABLED_IN_CLASSIC_MODE');
  }

  const amount = roundCoins(Number(topUpAmount));
  const { minAmount, maxAmount, creditsPerCurrencyUnit } = billingConfig.topUp;
  if (!Number.isFinite(amount) || amount < minAmount || amount > maxAmount) {
    throw AppError.badRequest(
      `Top-up amount must be between ${minAmount} and ${maxAmount}.`,
      'ERR_INVALID_TOPUP_AMOUNT',
      { minAmount, maxAmount }
    );
  }

  const creditsToCredit = computeTopUpCredits(amount, billingConfig.topUp);
  if (creditsToCredit <= 0) {
    throw AppError.badRequest('Calculated credit amount must be positive', 'ERR_INVALID_TOPUP_AMOUNT');
  }

  let appliedCoupon = null;
  let payableAmount = amount;
  let discountAmount = 0;
  if (couponCode && typeof couponCode === 'string' && couponCode.trim()) {
    const validated = await couponService.validateTopUpCoupon(couponCode, amount);
    appliedCoupon = validated.coupon;
    discountAmount = validated.discountAmount;
    payableAmount = validated.finalPrice;
    if (payableAmount < 0.01) {
      throw AppError.badRequest('Coupon discount cannot reduce payable amount below 0.01', 'ERR_COUPON_NOT_APPLICABLE');
    }
  }

  return {
    settings,
    amount,
    payableAmount,
    discountAmount,
    couponCode: appliedCoupon?.code || null,
    creditsPerCurrencyUnit,
    creditsToCredit,
    userSnapshot: buildUserSnapshot(req, userDoc),
  };
}

module.exports = {
  buildUserSnapshot,
  preparePlanCheckout,
  prepareTopUpCheckout,
};
