const { z } = require('zod');
const { isValidEntityId } = require('../../../utils/publicId');
const { isPrivateOrReservedIp, normalizeIpv4FromHost } = require('../../../lib/ssrfGuard');

const safeUrlOrRelativeSchema = z.string().trim().refine((val) => {
  if (!val) return true;
  if (val.startsWith('/') && !val.startsWith('//')) return true;
  try {
    const u = new URL(val);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}, { message: 'URL must be http, https, or relative path' });

const safeLatencyUrlSchema = z.string().trim().min(1, 'Node IP or hostname is required').max(255).refine((val) => {
  if (/[\s\r\n\0]/.test(val)) return false;
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(val);
  let parsed;
  try {
    parsed = new URL(hasScheme ? val : `https://${val}`);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost')) return false;
  const normV4 = normalizeIpv4FromHost(host);
  if (normV4 && isPrivateOrReservedIp(normV4)) return false;
  if (host.includes(':') && isPrivateOrReservedIp(host)) return false;
  return true;
}, { message: 'Invalid or disallowed node latency target' });

const platformSettingsSchema = z
  .object({
    platformLocationId: z.string().trim().optional().default(''),
    swapMb: z.coerce.number().int().default(-1),
    blockIoWeight: z.coerce.number().int().min(10).max(1000).default(500),
    cpuPinning: z.string().trim().optional().default(''),
  })
  .optional()
  .default({});

const createLocationSchema = z.object({
  name: z.string().trim().min(1, 'Location name is required').max(100, 'Name too long'),
  flag: safeUrlOrRelativeSchema.optional().default(''),
  latencyUrl: safeLatencyUrlSchema,
  serverLimit: z.coerce.number().int().nonnegative().default(0),
  hourlyRate: z.coerce.number().min(0).max(100000).optional().default(0),
  platform: platformSettingsSchema,
  allowedPlans: z.array(z.string().trim()).optional().default([]),
});

const updateLocationSchema = createLocationSchema.partial();

const locationIdParamSchema = z.object({
  id: z.string().refine((val) => isValidEntityId(val, 'location'), {
    message: 'Invalid location ID format',
  }),
});

module.exports = {
  createLocationSchema,
  updateLocationSchema,
  locationIdParamSchema,
};
