const { z } = require('zod');
const { isValidEntityId } = require('../../../utils/publicId');

const paymentIdParamSchema = z.object({
  id: z.string().refine((val) => isValidEntityId(val, 'payment'), { message: 'Invalid payment ID format' }),
});

const ledgerQuerySchema = z.object({
  status: z.string().optional(),
  provider: z.string().optional(),
  userId: z.string().optional(),
  search: z.string().optional(),
  sort: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

const updatePaymentSchema = z.object({
  status: z.enum(['PENDING', 'FAILED', 'VOIDED']).optional(),
  amount: z.coerce.number().finite().min(0).optional(),
  currency: z.string().trim().transform((v) => v.toUpperCase()).refine((v) => /^[A-Z]{3}$/.test(v), {
    message: 'Currency must be a 3-letter ISO 4217 code',
  }).optional(),
});

module.exports = {
  paymentIdParamSchema,
  ledgerQuerySchema,
  updatePaymentSchema,
};
