const { z } = require('zod');
const { isValidEntityId } = require('../../utils/publicId');

const createSubscriptionSchema = z.object({
  planId: z.string().refine((val) => isValidEntityId(val, 'plan'), { message: 'ERR_INVALID_PLAN_ID' }),
  billingCycle: z.enum(['monthly', 'quarterly', 'semi-annual', 'annual']).optional().default('monthly'),
  provider: z.enum(['paypal', 'razorpay']).optional().default('paypal'),
  couponCode: z.string().trim().max(64).optional().nullable(),
  currency: z.string().trim().length(3).optional().nullable(),
});

const confirmSubscriptionSchema = z.object({
  provider: z.enum(['paypal', 'razorpay']).optional(),
  subscriptionId: z.string().trim().min(6).max(100),
  razorpay_payment_id: z.string().trim().max(100).optional(),
  razorpay_signature: z.string().trim().max(200).optional(),
});

const adminListSubscriptionsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['all', 'incomplete', 'trialing', 'active', 'past_due', 'paused', 'canceled', 'expired']).optional().default('all'),
  provider: z.enum(['all', 'paypal', 'razorpay']).optional().default('all'),
  q: z.string().trim().max(100).optional().default(''),
});

module.exports = {
  createSubscriptionSchema,
  confirmSubscriptionSchema,
  adminListSubscriptionsSchema,
};
