const { z } = require('zod');
const { isValidEntityId } = require('../../utils/publicId');

const quoteSchema = z.object({
  memoryMb: z.coerce.number().int().min(128).max(10000000),
  cpuPercent: z.coerce.number().int().min(10).max(10000),
  diskMb: z.coerce.number().int().min(100).max(10000000),
  backups: z.coerce.number().int().min(0).max(1000).default(0),
  databases: z.coerce.number().int().min(0).max(1000).default(0),
  allocations: z.coerce.number().int().min(1).max(1000).default(1),
  locationId: z.string().refine((v) => isValidEntityId(v, 'location'), { message: 'Invalid location ID' }).optional(),
  eggId: z.string().refine((v) => isValidEntityId(v, 'egg'), { message: 'Invalid egg ID' }).optional(),
});

const transactionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const convertServerModeSchema = z.object({
  mode: z.enum(['classic', 'hourly']),
});

const serverIdParamSchema = z.object({
  id: z.string().refine((v) => isValidEntityId(v, 'server'), { message: 'ERR_INVALID_SERVER_ID' }),
});

const renewServerSchema = z.object({
  periods: z.coerce.number().int().min(1).max(720).default(1),
});

module.exports = {
  quoteSchema,
  transactionsQuerySchema,
  convertServerModeSchema,
  serverIdParamSchema,
  renewServerSchema,
};
