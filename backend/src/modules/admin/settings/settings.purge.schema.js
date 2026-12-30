const { z } = require('zod');
const { strictBoolean } = require('../../../lib/zodHelpers');

const purgeReasonsSchema = z.object({
  manual: strictBoolean.optional(),
  renewalExpired: strictBoolean.optional(),
  accountBanned: strictBoolean.optional(),
  compliance: strictBoolean.optional(),
});

const purgeFieldsSchema = z.object({
  enabled: strictBoolean.optional(),
  afterHours: z.coerce.number().int().min(1).max(8760).optional(),
  includeReasons: purgeReasonsSchema.optional(),
  notifyOwners: strictBoolean.optional(),
});

const purgeSchema = purgeFieldsSchema.extend({
  serverPurge: purgeFieldsSchema.optional(),
});

const runPurgeSchema = z.object({
  target: z.enum(['suspended', 'all']),
  respectTimer: strictBoolean.optional(),
  confirmText: z.string().trim().min(1).max(120),
});

module.exports = {
  purgeReasonsSchema,
  purgeSchema,
  runPurgeSchema,
};
