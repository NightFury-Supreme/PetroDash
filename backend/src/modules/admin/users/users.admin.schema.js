const { z } = require('zod');
const { isValidEntityId } = require('../../../utils/publicId');

const listUsersQuerySchema = z.object({
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  role: z.enum(['all', 'user', 'staff', 'admin']).optional(),
  status: z.enum(['all', 'active', 'banned']).optional(),
  sortBy: z.string().optional(),
  paginate: z.string().optional(),
});

const resourcesSchema = z.object({
  diskMb: z.coerce.number().int().min(0).optional(),
  memoryMb: z.coerce.number().int().min(0).optional(),
  cpuPercent: z.coerce.number().int().min(0).optional(),
  backups: z.coerce.number().int().min(0).optional(),
  databases: z.coerce.number().int().min(0).optional(),
  allocations: z.coerce.number().int().min(0).optional(),
  serverSlots: z.coerce.number().int().min(0).optional(),
}).partial();

const updateUserSchema = z.object({
  role: z.enum(['user', 'staff', 'admin']).optional(),
  coins: z.coerce.number().finite().min(0).refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6, { message: 'ERR_COINS_MAX_DECIMALS' }).optional(),
  resources: resourcesSchema.optional(),
  email: z.string().email('ERR_INVALID_EMAIL').optional(),
  username: z.string().trim().min(3, 'ERR_USERNAME_MIN').max(30, 'ERR_USERNAME_MAX').regex(/^[a-zA-Z0-9_-]+$/, 'ERR_USERNAME_FORMAT').optional(),
  firstName: z.string().max(64, 'ERR_FIRSTNAME_MAX').optional(),
  lastName: z.string().max(64, 'ERR_LASTNAME_MAX').optional(),
  referralCode: z
    .string()
    .trim()
    .min(1, 'ERR_REFERRAL_CODE_EMPTY')
    .min(3, 'ERR_REFERRAL_CODE_MIN')
    .max(20)
    .regex(/^[A-Za-z0-9_-]+$/, 'ERR_REFERRAL_CODE_FORMAT')
    .optional(),
  emailVerified: z.boolean().optional(),
  ban: z
    .object({
      isBanned: z.boolean(),
      reason: z.string().trim().optional(),
      until: z.union([z.string().datetime().nullable(), z.null()]).optional(),
    })
    .partial()
    .optional(),
});

const banUserSchema = z.object({
  isBanned: z.boolean(),
  reason: z.string().trim().optional(),
  durationMinutes: z.coerce.number().int().min(1).optional().nullable(),
});

const serverUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  limits: z
    .object({
      diskMb: z.coerce.number().int().min(100).optional(),
      memoryMb: z.coerce.number().int().min(128).optional(),
      cpuPercent: z.coerce.number().int().min(10).optional(),
      backups: z.coerce.number().int().min(0).optional(),
      databases: z.coerce.number().int().min(0).optional(),
      allocations: z.coerce.number().int().min(1).optional(),
    })
    .optional(),
});

const addPlanSchema = z.object({
  planId: z.string().refine((val) => isValidEntityId(val, 'plan'), { message: 'ERR_INVALID_PLAN_ID' }),
  months: z.coerce.number().int().min(0).max(120).optional(),
  billingCycle: z.enum(['monthly', 'quarterly', 'semi-annual', 'annual', 'lifetime']).optional(),
});

const userActivityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

const sessionIdParamSchema = z.object({
  id: z.string().trim().refine((val) => isValidEntityId(val, 'user'), { message: 'ERR_INVALID_ID' }),
  sessionId: z.string().trim().refine((val) => isValidEntityId(val, 'usersession'), { message: 'ERR_INVALID_SESSION_ID' }),
});

const userParamSchema = z.object({
  id: z.string().trim().refine((val) => isValidEntityId(val, 'user'), { message: 'ERR_INVALID_ID' }),
});

const verifyEmailSchema = z.object({
  verified: z.boolean().optional(),
});

module.exports = {
  listUsersQuerySchema,
  resourcesSchema,
  updateUserSchema,
  banUserSchema,
  serverUpdateSchema,
  addPlanSchema,
  userActivityQuerySchema,
  sessionIdParamSchema,
  userParamSchema,
  verifyEmailSchema,
};
