const mongoose = require('mongoose');
const Plan = require('../../../models/Plan');
const UserPlan = require('../../../models/UserPlan');
const { getOrSetCache } = require('../../../lib/redis');
const { withEntityLock } = require('../../../lib/entityLock');
const { writeAudit } = require('../../../middleware/audit');
const AppError = require('../../../utils/AppError');
const { buildIdFilter, formatPublicEntity } = require('../../../utils/publicId');
const { pickAllowedFields, computeFieldDiffs } = require('../../../utils/safeFields');
const { normalizeBillingCycleDiscounts } = require('../../../lib/planPricing');
const categoriesService = require('./plans.categories.service');
const { invalidatePlanCaches } = categoriesService;

const PLAN_SCALAR_FIELDS = [
  'name', 'description', 'strikeThroughPrice', 'pricePerMonth', 'pricePerYear',
  'visibility', 'availableAt', 'availableUntil', 'stock', 'limitPerCustomer',
  'category', 'redirectionLink', 'availableBillingCycles', 'staffNotes',
  'popular', 'enabled', 'sortOrder',
];
const PLAN_BILLING_OPTION_FIELDS = ['renewable', 'nonRenewable', 'lifetime'];
const PLAN_RECURRENT_FIELDS = ['cpuPercent', 'memoryMb', 'diskMb'];
const PLAN_CONTENT_SCALAR_FIELDS = ['additionalAllocations', 'databases', 'backups', 'coins', 'serverLimit'];
const LOCK_OPTS = {
  notFoundMessage: 'Plan not found',
  notFoundCode: 'ERR_PLAN_NOT_FOUND',
  errorMessage: 'ERR_OPERATION_IN_PROGRESS',
  errorCode: 'ERR_OPERATION_IN_PROGRESS',
  statusCode: 409,
};

const PLAN_PATCH_FIELDS = ['enabled', 'visibility', 'popular', 'sortOrder'];
const listPlans = async (page = 1, limit = 10) => {
  const cacheKey = `admin:plans:list:${page}:${limit}`;
  return getOrSetCache(cacheKey, async () => {
    const skip = (page - 1) * limit;

    const total = await Plan.countDocuments();
    const plans = await Plan.find()
      .populate('category', 'name publicId')
      .sort({ sortOrder: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const planIds = plans.map((p) => p._id);
    const purchaseStats = await UserPlan.aggregate([
      { $match: { planId: { $in: planIds } } },
      {
        $group: {
          _id: '$planId',
          totalPurchases: { $sum: 1 },
          currentUsers: {
            $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] },
          },
        },
      },
    ]);

    const statsMap = purchaseStats.reduce((acc, curr) => {
      acc[curr._id.toString()] = curr;
      return acc;
    }, {});

    const enrichedPlans = plans.map((plan) => {
      const stat = statsMap[plan._id.toString()];
      const clean = formatPublicEntity({
        ...plan,
        totalPurchases: stat ? stat.totalPurchases : 0,
        currentUsers: stat ? stat.currentUsers : 0,
      }, 'plan');
      if (clean.category && typeof clean.category === 'object') {
        clean.category = formatPublicEntity(clean.category, 'planCategory');
      }
      return clean;
    });

    return {
      plans: enrichedPlans,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }, 30);
};

const getPlan = async (id) => {
  const plan = await Plan.findOne(buildIdFilter(id)).populate('category', 'name publicId').lean();
  if (!plan) {
    throw new AppError('Plan not found', 404, 'ERR_PLAN_NOT_FOUND');
  }

  const stats = await UserPlan.aggregate([
    { $match: { planId: plan._id } },
    {
      $group: {
        _id: null,
        totalPurchases: { $sum: 1 },
        currentUsers: {
          $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] },
        },
      },
    },
  ]);

  if (stats.length > 0) {
    plan.totalPurchases = stats[0].totalPurchases;
    plan.currentUsers = stats[0].currentUsers;
  } else {
    plan.totalPurchases = 0;
    plan.currentUsers = 0;
  }

  const clean = formatPublicEntity(plan, 'plan');
  if (clean.category && typeof clean.category === 'object') {
    clean.category = formatPublicEntity(clean.category, 'planCategory');
  }
  return clean;
};

const createPlan = async (data, req) => {
  const validatedData = { ...data };

  if (validatedData.category) {
    const PlanCategory = require('../../../models/PlanCategory');
    const cat = await PlanCategory.findOne(buildIdFilter(validatedData.category)).select('_id').lean();
    if (!cat) {
      throw AppError.badRequest('Plan category not found', 'ERR_CATEGORY_NOT_FOUND');
    }
    validatedData.category = cat._id;
  }

  if (validatedData.availableAt) {
    validatedData.availableAt = new Date(validatedData.availableAt);
  }
  if (validatedData.availableUntil) {
    validatedData.availableUntil = new Date(validatedData.availableUntil);
  }
  validatedData.billingCycleDiscounts = normalizeBillingCycleDiscounts(validatedData.billingCycleDiscounts, Boolean(validatedData.billingOptions?.lifetime));

  const plan = new Plan(validatedData);
  await plan.save();

  const pubId = plan.publicId;
  await writeAudit(req, 'admin.plan.create', 'plan', pubId, { created: validatedData });
  await invalidatePlanCaches(pubId);

  const created = await Plan.findById(plan._id).populate('category', 'name publicId').lean();
  const clean = formatPublicEntity(created, 'plan');
  if (clean.category && typeof clean.category === 'object') {
    clean.category = formatPublicEntity(clean.category, 'planCategory');
  }
  return clean;
};

const updatePlan = async (id, data, req) => {
  return withEntityLock(Plan, id, 'admin:plans:lock', 3000, async (canonical) => {
    const plan = await Plan.findById(canonical._id);
    if (!plan) {
      throw new AppError('Plan not found', 404, 'ERR_PLAN_NOT_FOUND');
    }

    const validatedData = pickAllowedFields(data, [...PLAN_SCALAR_FIELDS, 'billingOptions', 'billingCycleDiscounts', 'productContent']);

    if (validatedData.category) {
      const PlanCategory = require('../../../models/PlanCategory');
      const cat = await PlanCategory.findOne(buildIdFilter(validatedData.category)).select('_id').lean();
      if (!cat) {
        throw AppError.badRequest('Plan category not found', 'ERR_CATEGORY_NOT_FOUND');
      }
      validatedData.category = cat._id;
    }

    if (validatedData.availableAt) {
      validatedData.availableAt = new Date(validatedData.availableAt);
    }
    if (validatedData.availableUntil) {
      validatedData.availableUntil = new Date(validatedData.availableUntil);
    }

    const originalPlan = plan.toObject();
    Object.assign(plan, pickAllowedFields(validatedData, PLAN_SCALAR_FIELDS));
    if (validatedData.billingOptions && typeof validatedData.billingOptions === 'object') {
      const existingBilling = pickAllowedFields(plan.billingOptions || {}, PLAN_BILLING_OPTION_FIELDS);
      const nextBilling = pickAllowedFields(validatedData.billingOptions, PLAN_BILLING_OPTION_FIELDS);
      if (nextBilling.lifetime !== undefined && Boolean(nextBilling.lifetime) !== Boolean(existingBilling.lifetime)) {
        throw AppError.badRequest('Plan billing type cannot be changed after creation', 'ERR_PLAN_BILLING_TYPE_IMMUTABLE');
      }
      plan.billingOptions = {
        ...existingBilling,
        ...nextBilling,
        lifetime: Boolean(existingBilling.lifetime),
      };
      if (plan.billingOptions.lifetime) validatedData.availableBillingCycles = [];
      plan.markModified('billingOptions');
    }
    if (validatedData.billingCycleDiscounts || plan.billingOptions?.lifetime) {
      plan.billingCycleDiscounts = normalizeBillingCycleDiscounts(validatedData.billingCycleDiscounts ?? plan.billingCycleDiscounts, Boolean(plan.billingOptions?.lifetime));
      plan.markModified('billingCycleDiscounts');
    }
    if (validatedData.productContent && typeof validatedData.productContent === 'object') {
      const existingContent = plan.productContent || {};
      const existingRecurrent = pickAllowedFields(existingContent.recurrentResources || {}, PLAN_RECURRENT_FIELDS);
      const nextRecurrent = validatedData.productContent.recurrentResources && typeof validatedData.productContent.recurrentResources === 'object'
        ? { ...existingRecurrent, ...pickAllowedFields(validatedData.productContent.recurrentResources, PLAN_RECURRENT_FIELDS) }
        : existingRecurrent;
      plan.productContent = {
        ...pickAllowedFields(existingContent, PLAN_CONTENT_SCALAR_FIELDS),
        ...pickAllowedFields(validatedData.productContent, PLAN_CONTENT_SCALAR_FIELDS),
        recurrentResources: nextRecurrent,
      };
      plan.markModified('productContent');
    }
    if (validatedData.availableBillingCycles) plan.markModified('availableBillingCycles');
    await plan.save();

    const newPlan = plan.toObject();
    const changes = computeFieldDiffs(validatedData, originalPlan, newPlan);
    const pubId = plan.publicId;
    await writeAudit(req, 'admin.plan.update', 'plan', pubId, {
      changes: Object.keys(changes).length > 0 ? changes : undefined,
    });

    await invalidatePlanCaches(pubId);

    const updated = await Plan.findById(plan._id).lean();
    return formatPublicEntity(updated, 'plan');
  }, LOCK_OPTS);
};

const patchPlan = async (id, data, req) => {
  return withEntityLock(Plan, id, 'admin:plans:lock', 3000, async (canonical) => {
    const plan = await Plan.findById(canonical._id);
    if (!plan) {
      throw new AppError('Plan not found', 404, 'ERR_PLAN_NOT_FOUND');
    }

    const updateData = pickAllowedFields(data, PLAN_PATCH_FIELDS);

    if (Object.keys(updateData).length === 0) {
      throw new AppError('No valid fields to update', 400, 'ERR_NO_FIELDS_TO_UPDATE');
    }

    const originalPlan = plan.toObject();
    Object.assign(plan, updateData);
    await plan.save();

    const changes = computeFieldDiffs(updateData, originalPlan, plan.toObject(), PLAN_PATCH_FIELDS);

    const pubId = plan.publicId;
    await writeAudit(req, 'admin.plan.update', 'plan', pubId, { changes });
    await invalidatePlanCaches(pubId);

    const updated = await Plan.findById(plan._id).lean();
    return formatPublicEntity(updated, 'plan');
  }, LOCK_OPTS);
};

const deletePlan = async (id, req) => {
  return withEntityLock(Plan, id, 'admin:plans:lock', 3000, async (canonical) => {
    const plan = await Plan.findById(canonical._id);
    if (!plan) throw new AppError('Plan not found', 404, 'ERR_PLAN_NOT_FOUND');

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const activeUsers = await UserPlan.countDocuments({ planId: plan._id, status: 'active' }).session(session);
        if (activeUsers > 0) throw AppError.badRequest('ERR_PLAN_ASSIGNED_TO_USERS', 'ERR_PLAN_ASSIGNED_TO_USERS');
        await Plan.findByIdAndDelete(plan._id, { session });
      });
    } finally {
      await session.endSession();
    }

    const pubId = plan.publicId;
    await writeAudit(req, 'admin.plan.delete', 'plan', pubId, { planName: plan.name });
    await invalidatePlanCaches(pubId);
  }, LOCK_OPTS);
};

module.exports = {
  listPlans,
  getPlan,
  createPlan,
  updatePlan,
  patchPlan,
  deletePlan,
  getCategories: categoriesService.getCategories,
  createCategory: categoriesService.createCategory,
  updateCategory: categoriesService.updateCategory,
  deleteCategory: categoriesService.deleteCategory,
};
