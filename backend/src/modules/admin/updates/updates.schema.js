const { z } = require('zod');

const updateVersionSchema = z
  .string()
  .trim()
  .max(40)
  .regex(/^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/, 'Invalid version format');

const updateSettingsSchema = z.object({
  autoUpdateEnabled: z.boolean(),
});

const applyUpdateSchema = z.object({
  targetVersion: updateVersionSchema.optional(),
});

module.exports = {
  updateSettingsSchema,
  applyUpdateSchema,
};
