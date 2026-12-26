const mongoose = require('mongoose');
const Coupon = require('../../../models/Coupon');
const Plan = require('../../../models/Plan');
const AppError = require('../../../utils/AppError');
const { getCache, setCache, deleteCache, deleteCachePattern } = require('../../../lib/redis');
const { withEntityLock } = require('../../../lib/entityLock');
const { buildIdFilter, formatPublicEntity, isValidPublicId } = require('../../../utils/publicId');
const { computeFieldDiffs, escapeRegex } = require('../../../utils/safeFields');

const CACHE_TTL_SECONDS = 60;
const COUPON_CODE_REGEX = /^[A-Z0-9_-]{1,50}$/;

const invalidateCouponCaches = async (publicId = null) => {
  const ops = [deleteCachePattern('admin:coupons:list:*')];
  if (publicId) ops.push(deleteCache(`admin:coupons:detail:${publicId}`));
  await Promise.all(ops);
};

const parseDate = (d) => {
  if (!d) return null;
  const parsed = new Date(d);
  if (isNaN(parsed.getTime())) throw new AppError('Invalid date format', 400, 'ERR_VALIDATION_FAILED');
  return parsed;
};

const assertValidDateRange = (from, until) => {
  if (from && until && from.getTime() > until.getTime()) {
    throw new AppError('Start date must be before end date', 400, 'ERR_VALIDATION_FAILED');
  }
};

const parseMaxRedemptions = (val) => {
  if (val === undefined || val === null || val === '') return 0;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) throw new AppError('Invalid maxRedemptions value', 400, 'ERR_VALIDATION_FAILED');
  return Math.floor(num);
};

const mapPlanPublicIds = (planIds) =>
  Array.isArray(planIds)
    ? planIds
        .map((p) => (p && typeof p === 'object' && p.publicId ? p.publicId : (typeof p === 'string' && isValidPublicId(p, 'plan') ? p : null)))
        .filter(Boolean)
    : [];

const formatCouponWithPlans = (doc, populatedPlanIds) => {
  const formatted = formatPublicEntity(doc, 'coupon');
  if (Array.isArray(populatedPlanIds)) formatted.appliesToPlanIds = mapPlanPublicIds(populatedPlanIds);
  return formatted;
};

async function resolveValidatedPlanIds(appliesToPlanIds) {
  if (!Array.isArray(appliesToPlanIds) || appliesToPlanIds.length === 0) return [];
  const uniqueIds = [...new Set(appliesToPlanIds)];
  const plans = await Plan.find(buildIdFilter(uniqueIds)).select('_id').lean();
  if (plans.length !== uniqueIds.length) {
    throw new AppError('One or more plan IDs are invalid', 400, 'ERR_INVALID_PLAN_ID');
  }
  return plans.map((p) => p._id);
}

class CouponsService {
  async listCoupons({ page = 1, limit = 10, search = '', status = 'all', type = 'all', sort = 'newest' }) {
    const skip = (page - 1) * limit;
    const enc = (v) => encodeURIComponent(String(v || ''));
    const cacheKey = `admin:coupons:list:${page}:${limit}:${enc(search)}:${enc(status)}:${enc(type)}:${enc(sort)}`;
    const cached = await getCache(cacheKey);
    if (cached) return cached;

    const query = {};
    if (search.trim()) query.code = { $regex: escapeRegex(search.trim()), $options: 'i' };

    const now = new Date();
    if (status === 'active') {
      query.enabled = true;
      query.$and = [
        { $or: [{ validUntil: null }, { validUntil: { $gte: now } }] },
        { $or: [{ validFrom: null }, { validFrom: { $exists: false } }, { validFrom: { $lte: now } }] },
      ];
    } else if (status === 'disabled') {
      query.enabled = false;
    } else if (status === 'expired') {
      query.validUntil = { $lt: now };
    }

    if (type === 'percentage') query.type = 'percentage';
    else if (type === 'fixed') query.type = 'fixed';

    let sortCriteria = { createdAt: -1 };
    if (sort === 'oldest') sortCriteria = { createdAt: 1 };
    else if (sort === 'value_desc') sortCriteria = { value: -1 };
    else if (sort === 'value_asc') sortCriteria = { value: 1 };
    else if (sort === 'redemptions_desc') sortCriteria = { redeemedCount: -1, createdAt: -1 };

    const [coupons, total] = await Promise.all([
      Coupon.find(query).populate('appliesToPlanIds', 'publicId').sort(sortCriteria).skip(skip).limit(limit).lean(),
      Coupon.countDocuments(query),
    ]);

    const response = {
      coupons: coupons.map((c) => formatCouponWithPlans(c, c.appliesToPlanIds)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };

    await setCache(cacheKey, response, CACHE_TTL_SECONDS);
    return response;
  }

  async getCouponById(id) {
    const cacheKey = `admin:coupons:detail:${encodeURIComponent(String(id))}`;
    const cached = await getCache(cacheKey);
    if (cached) return cached;

    const coupon = await Coupon.findOne(buildIdFilter(id)).populate('appliesToPlanIds', 'publicId').lean();
    if (!coupon) throw new AppError('Coupon not found', 404, 'ERR_COUPON_NOT_FOUND');

    const formatted = formatCouponWithPlans(coupon, coupon.appliesToPlanIds);
    await setCache(cacheKey, formatted, CACHE_TTL_SECONDS);
    return formatted;
  }

  async createCoupon(data) {
    const { code, type, value, validFrom, validUntil, maxRedemptions, appliesToPlanIds, enabled } = data;
    if (!code || !code.trim()) throw new AppError('Coupon code is required', 400, 'ERR_COUPON_CODE_REQUIRED');
    const normalizedCode = code.trim().toUpperCase();
    if (!COUPON_CODE_REGEX.test(normalizedCode)) throw new AppError('Invalid coupon code format', 400, 'ERR_COUPON_CODE_INVALID');
    if (!['percentage', 'fixed'].includes(type)) throw new AppError('Type must be percentage or fixed', 400, 'ERR_COUPON_TYPE_INVALID');

    const numValue = Number(value);
    if (!Number.isFinite(numValue) || numValue <= 0) throw new AppError('Value must be greater than 0', 400, 'ERR_COUPON_VALUE_INVALID');
    if (type === 'percentage' && numValue > 100) throw new AppError('Percentage cannot exceed 100', 400, 'ERR_COUPON_PERCENTAGE_EXCEEDED');

    const parsedValidFrom = parseDate(validFrom);
    const parsedValidUntil = parseDate(validUntil);
    assertValidDateRange(parsedValidFrom, parsedValidUntil);
    const parsedMaxRedemptions = parseMaxRedemptions(maxRedemptions);

    const existingCoupon = await Coupon.findOne({ code: normalizedCode }).select('_id').lean();
    if (existingCoupon) throw new AppError('Coupon code already exists', 409, 'ERR_COUPON_CODE_EXISTS');

    const resolvedPlanIds = await resolveValidatedPlanIds(appliesToPlanIds);
    const coupon = new Coupon({
      code: normalizedCode,
      type,
      value: numValue,
      validFrom: parsedValidFrom || undefined,
      validUntil: parsedValidUntil || undefined,
      maxRedemptions: parsedMaxRedemptions,
      appliesToPlanIds: resolvedPlanIds,
      enabled: enabled !== undefined ? !!enabled : true,
      redeemedCount: 0,
    });

    await coupon.save();
    await invalidateCouponCaches(coupon.publicId);
    await coupon.populate('appliesToPlanIds', 'publicId');
    return formatCouponWithPlans(coupon.toObject(), coupon.appliesToPlanIds);
  }

  async updateCoupon(id, data) {
    return withEntityLock(Coupon, id, 'admin:coupons:lock', 3000, async (canonical) => {
      const { code, type, value, validFrom, validUntil, maxRedemptions, appliesToPlanIds, enabled } = data;
      const coupon = await Coupon.findById(canonical._id);
      if (!coupon) throw new AppError('Coupon not found', 404, 'ERR_COUPON_NOT_FOUND');

      const originalCoupon = coupon.toObject();
      if (type && !['percentage', 'fixed'].includes(type)) throw new AppError('Type must be percentage or fixed', 400, 'ERR_COUPON_TYPE_INVALID');

      const effectiveType = type !== undefined ? type : coupon.type;
      if (value !== undefined) {
        const numValue = Number(value);
        if (!Number.isFinite(numValue) || numValue <= 0) throw new AppError('Value must be greater than 0', 400, 'ERR_COUPON_VALUE_INVALID');
        coupon.value = numValue;
      }
      if (effectiveType === 'percentage' && coupon.value > 100) throw new AppError('Percentage cannot exceed 100', 400, 'ERR_COUPON_PERCENTAGE_EXCEEDED');

      if (code !== undefined) {
        const normalizedCode = code.trim().toUpperCase();
        if (!COUPON_CODE_REGEX.test(normalizedCode)) throw new AppError('Invalid coupon code format', 400, 'ERR_COUPON_CODE_INVALID');
        if (normalizedCode !== coupon.code) {
          const exists = await Coupon.findOne({ code: normalizedCode, _id: { $ne: coupon._id } }).select('_id').lean();
          if (exists) throw new AppError('Coupon code already exists', 409, 'ERR_COUPON_CODE_EXISTS');
          coupon.code = normalizedCode;
        }
      }

      if (type !== undefined) coupon.type = type;
      if (validFrom !== undefined) coupon.validFrom = parseDate(validFrom);
      if (validUntil !== undefined) coupon.validUntil = parseDate(validUntil);
      assertValidDateRange(coupon.validFrom, coupon.validUntil);
      if (maxRedemptions !== undefined) coupon.maxRedemptions = parseMaxRedemptions(maxRedemptions);
      if (appliesToPlanIds !== undefined) coupon.appliesToPlanIds = await resolveValidatedPlanIds(appliesToPlanIds);
      if (enabled !== undefined) coupon.enabled = !!enabled;

      await coupon.save();
      const changes = computeFieldDiffs(data, originalCoupon, coupon.toObject());
      await invalidateCouponCaches(coupon.publicId);
      await coupon.populate('appliesToPlanIds', 'publicId');
      return { coupon: formatCouponWithPlans(coupon.toObject(), coupon.appliesToPlanIds), changes };
    }, {
      notFoundMessage: 'Coupon not found',
      notFoundCode: 'ERR_COUPON_NOT_FOUND',
      errorMessage: 'ERR_OPERATION_IN_PROGRESS',
      errorCode: 'ERR_OPERATION_IN_PROGRESS',
      statusCode: 409,
    });
  }

  async deleteCoupon(id) {
    return withEntityLock(Coupon, id, 'admin:coupons:lock', 3000, async (canonical) => {
      const coupon = await Coupon.findById(canonical._id);
      if (!coupon) throw new AppError('Coupon not found', 404, 'ERR_COUPON_NOT_FOUND');

      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const liveCoupon = await Coupon.findById(coupon._id).session(session);
          if (!liveCoupon) throw new AppError('Coupon not found', 404, 'ERR_COUPON_NOT_FOUND');
          if (liveCoupon.redeemedCount > 0) {
            throw new AppError('Cannot delete coupon: Coupon has already been redeemed by users', 400, 'ERR_COUPON_ALREADY_USED');
          }
          await Coupon.findByIdAndDelete(coupon._id, { session });
        });
      } finally {
        await session.endSession();
      }

      await invalidateCouponCaches(coupon.publicId);
      return formatPublicEntity(coupon.toObject(), 'coupon');
    }, {
      notFoundMessage: 'Coupon not found',
      notFoundCode: 'ERR_COUPON_NOT_FOUND',
      errorMessage: 'ERR_OPERATION_IN_PROGRESS',
      errorCode: 'ERR_OPERATION_IN_PROGRESS',
      statusCode: 409,
    });
  }
}

module.exports = new CouponsService();
