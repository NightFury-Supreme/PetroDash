const { z } = require('zod');

const validateCouponSchema = z.object({
  code: z.string().trim().min(1, 'code is required').max(50, 'code is too long'),
  planId: z.string().trim().min(1).max(50).optional(),
  billingCycle: z.enum(['monthly', 'quarterly', 'semi-annual', 'annual', 'lifetime']).optional().default('monthly'),
  topUpAmount: z.coerce.number().positive().max(10000000).optional(),
}).refine((data) => Boolean(data.planId) || data.topUpAmount !== undefined, {
  message: 'Either planId or topUpAmount is required',
});

module.exports = {
  validateCouponSchema,
};
