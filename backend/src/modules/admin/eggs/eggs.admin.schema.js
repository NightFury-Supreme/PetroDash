const { z } = require('zod');
const { strictBoolean } = require('../../../lib/zodHelpers');
const { isValidEntityId } = require('../../../utils/publicId');

const safeUrlSchema = z.string().trim().refine((val) => {
  if (!val) return true;
  if (val.startsWith('/') && !val.startsWith('//')) return true;
  try {
    const u = new URL(val);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}, { message: 'URL must be http, https, or relative path' });

const envVarSchema = z.object({
  key: z.string().trim().min(1, 'Environment variable key is required'),
  value: z.string().default(''),
});

const createEggSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100, 'Name must not exceed 100 characters'),
  category: z.string().trim().min(1, 'Category is required'),
  icon: safeUrlSchema.refine((val) => val.length > 0, { message: 'Icon path is required' }),
  pterodactylEggId: z.coerce.number().int().nonnegative('Egg ID must be a non-negative integer'),
  pterodactylNestId: z.coerce.number().int().nonnegative('Nest ID must be a non-negative integer'),
  recommended: strictBoolean.optional().default(false),
  hourlyRate: z.coerce.number().min(0).max(100000).optional().default(0),
  description: z.string().trim().min(1, 'Description is required').max(150, 'Description cannot exceed 150 characters'),
  env: z.array(envVarSchema).optional().default([]),
  allowedPlans: z.array(z.string()).optional().default([]),
});

const updateEggSchema = createEggSchema.partial();

const eggIdParamSchema = z.object({
  id: z.string().trim().min(1, 'Egg ID is required').refine((val) => isValidEntityId(val, 'egg'), {
    message: 'Invalid egg ID format',
  }),
});

const eggCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(50, 'Category name must not exceed 50 characters'),
});

const eggCategoryIdParamSchema = z.object({
  id: z.string().trim().min(1, 'Category ID is required').refine((val) => isValidEntityId(val, 'eggcategory'), {
    message: 'Invalid category ID format',
  }),
});

module.exports = {
  envVarSchema,
  createEggSchema,
  updateEggSchema,
  eggIdParamSchema,
  eggCategorySchema,
  eggCategoryIdParamSchema,
};
