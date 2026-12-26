const Coupon = require('../../models/Coupon');
const Plan = require('../../models/Plan');
const AppError = require('../../utils/AppError');
const { getSettings } = require('../../lib/settings');
const { buildIdFilter } = require('../../utils/publicId');
const { roundCoins, isHourlyMode } = require('../billing/billing.pricing');

async function loadAndCheckCoupon(code) {
  const cleanCode = String(code || '').toUpperCase().trim();
  const coupon = await Coupon.findOne({ code: { $eq: cleanCode } }).lean();
  if (!coupon) throw AppError.notFound('Invalid coupon', 'ERR_COUPON_INVALID');
  if (!coupon.enabled) throw AppError.badRequest('Coupon is disabled', 'ERR_COUPON_DISABLED');

  const now = new Date();
  if (coupon.validFrom && now < coupon.validFrom) throw AppError.badRequest('Coupon not yet valid', 'ERR_COUPON_NOT_YET_VALID');
  if (coupon.validUntil && now > coupon.validUntil) throw AppError.badRequest('Coupon expired', 'ERR_COUPON_EXPIRED');
  if (coupon.maxRedemptions && coupon.redeemedCount >= coupon.maxRedemptions) {
    throw AppError.badRequest('Coupon usage limit reached', 'ERR_COUPON_LIMIT_REACHED');
  }
  return coupon;
}

function resolveCyclePrice(plan, billingCycle = 'monthly') {
  const monthly = Math.max(0, Number(plan.pricePerMonth || 0));
  const annual = Number(plan.pricePerYear || 0);
  if (billingCycle === 'annual' && annual > 0) return annual;
  if (billingCycle === 'quarterly') return roundCoins(monthly * 3);
  if (billingCycle === 'semi-annual') return roundCoins(monthly * 6);
  if (billingCycle === 'annual') return roundCoins(monthly * 12);
  return monthly;
}

function computeDiscount(price, coupon) {
  const basePrice = Math.max(0, Number(price || 0));
  const rawDiscount = coupon.type === 'percentage'
    ? (basePrice * Number(coupon.value || 0)) / 100
    : Number(coupon.value || 0);
  const discountAmount = roundCoins(Math.min(basePrice, Math.max(0, rawDiscount)));
  const finalPrice = roundCoins(Math.max(0, basePrice - discountAmount));
  return { originalPrice: roundCoins(basePrice), discountAmount, finalPrice };
}

class CouponService {
  async validateCoupon(code, planId, billingCycle = 'monthly') {
    const settings = await getSettings();
    if (isHourlyMode(settings)) {
      throw AppError.forbidden('Plan coupons are only available in Resource Plans billing mode', 'ERR_MODE_MISMATCH');
    }

    const plan = await Plan.findOne(buildIdFilter(planId)).lean();
    if (!plan) throw AppError.notFound('Plan not found', 'ERR_PLAN_NOT_FOUND');
    if (plan.enabled === false) throw AppError.badRequest('Plan is disabled', 'ERR_PLAN_UNAVAILABLE');

    const now = new Date();
    if (plan.availableAt && now < new Date(plan.availableAt)) {
      throw AppError.badRequest('Plan is not yet available', 'ERR_PLAN_UNAVAILABLE');
    }
    if (plan.availableUntil && now > new Date(plan.availableUntil)) {
      throw AppError.badRequest('Plan is no longer available', 'ERR_PLAN_UNAVAILABLE');
    }

    const coupon = await loadAndCheckCoupon(code);
    if (coupon.appliesToPlanIds && coupon.appliesToPlanIds.length > 0) {
      if (!coupon.appliesToPlanIds.map(String).includes(String(plan._id))) {
        throw AppError.badRequest('Coupon not applicable to this plan', 'ERR_COUPON_NOT_APPLICABLE');
      }
    }

    const pricing = computeDiscount(resolveCyclePrice(plan, billingCycle), coupon);
    return {
      valid: true,
      coupon: { code: coupon.code, type: coupon.type, value: coupon.value },
      ...pricing,
    };
  }

  async validateTopUpCoupon(code, amount) {
    const settings = await getSettings();
    if (!isHourlyMode(settings)) {
      throw AppError.forbidden('Top-up coupons are only available in Pay-As-You-Go billing mode', 'ERR_MODE_MISMATCH');
    }

    const coupon = await loadAndCheckCoupon(code);
    if (coupon.appliesToPlanIds && coupon.appliesToPlanIds.length > 0) {
      throw AppError.badRequest('Coupon is restricted to hosting plans', 'ERR_COUPON_NOT_APPLICABLE');
    }

    const pricing = computeDiscount(amount, coupon);
    return {
      valid: true,
      coupon: { code: coupon.code, type: coupon.type, value: coupon.value },
      ...pricing,
    };
  }
}

module.exports = new CouponService();
