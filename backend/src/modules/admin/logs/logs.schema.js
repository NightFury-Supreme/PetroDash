const { z } = require('zod');

const logsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
  q: z.string().trim().max(100).optional(),
  matchedActions: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .transform((val) => {
      if (!val) return undefined;
      const items = [...new Set(val.split(',').map((s) => s.trim()).filter((s) => /^[a-z0-9._-]+$/i.test(s)))].slice(0, 50);
      return items.length > 0 ? items : undefined;
    }),
  action: z.string().trim().optional(),
  actorId: z.string().trim().optional(),
  resourceType: z.string().trim().optional(),
  requestId: z.string().trim().optional(),
  severity: z.enum(['ALL', 'all', 'INFO', 'info', 'WARN', 'warn', 'ERROR', 'error', 'CRITICAL', 'critical', 'DEBUG', 'debug', 'HIGH', 'high', 'LOW', 'low', 'MEDIUM', 'medium']).optional(),
  sortBy: z
    .enum(['newest', 'oldest', 'date_desc', 'date_asc', 'action_asc', 'action_desc', 'type_asc'])
    .optional()
    .default('date_desc'),
});

module.exports = {
  logsQuerySchema,
};

