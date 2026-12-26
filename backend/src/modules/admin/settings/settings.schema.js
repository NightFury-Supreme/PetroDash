const { z } = require('zod');

const safeUrlOrRelativeSchema = z.string().max(500).refine((val) => {
  const s = String(val || '').trim();
  if (!s) return true;
  if (s.startsWith('/') && !s.startsWith('//')) return true;
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}, { message: 'URL must be http, https, or relative path' });

const safeHttpUrlSchema = z.string().max(500).refine((val) => {
  const s = String(val || '').trim();
  if (!s) return true;
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}, { message: 'URL must use http or https protocol' });

const brandSchema = z.object({
  siteName: z
    .string()
    .min(1, 'Site name must be at least 1 character')
    .max(100, 'Site name must be less than 100 characters')
    .regex(/^[^<>]*$/, 'Site name cannot contain HTML tags')
    .optional(),
  siteIcon: safeUrlOrRelativeSchema.optional().or(z.literal('')),
});

const timezoneRefinement = (tz) => {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch (_e) {
    return false;
  }
};

const localizationSchema = z.object({
  currency: z.string().min(3).max(3).optional(),
  timezone: z.string().refine(timezoneRefinement, 'Invalid IANA timezone').optional(),
  localization: z.object({
    currency: z.string().min(3).max(3).optional(),
    timezone: z.string().refine(timezoneRefinement, 'Invalid IANA timezone').optional(),
  }).optional(),
});

const discordSchema = z.object({
  enabled: z.coerce.boolean().optional(),
  autoJoin: z.coerce.boolean().optional(),
  clientId: z.string().max(200).optional().or(z.literal('')),
  clientSecret: z.string().max(200).optional().or(z.literal('')),
  redirectUri: safeHttpUrlSchema.optional().or(z.literal('')),
  botToken: z.string().max(200).optional().or(z.literal('')),
  guildId: z.string().max(50).optional().or(z.literal('')),
});

const googleSchema = z.object({
  enabled: z.coerce.boolean().optional(),
  clientId: z.string().max(200).optional().or(z.literal('')),
  clientSecret: z.string().max(200).optional().or(z.literal('')),
  redirectUri: safeHttpUrlSchema.optional().or(z.literal('')),
});

const authObjectSchema = z.object({
  emailLogin: z.coerce.boolean().optional(),
  emailVerification: z.coerce.boolean().optional(),
  discord: discordSchema.optional(),
  google: googleSchema.optional(),
});

const authSchema = z.object({
  emailLogin: z.coerce.boolean().optional(),
  emailVerification: z.coerce.boolean().optional(),
  discord: discordSchema.optional(),
  google: googleSchema.optional(),
  auth: authObjectSchema.optional(),
});

const smtpObjectSchema = z.object({
  enabled: z.coerce.boolean().optional(),
  host: z.string().min(1).max(200).optional().or(z.literal('')),
  port: z.coerce.number().int().min(1).max(65535).optional(),
  secure: z.coerce.boolean().optional(),
  user: z.string().max(200).optional().or(z.literal('')),
  pass: z.string().max(500).optional().or(z.literal('')),
  fromEmail: z.string().email().optional().or(z.literal('')),
});

const emailSchema = z.object({
  enabled: z.coerce.boolean().optional(),
  host: z.string().min(1).max(200).optional().or(z.literal('')),
  port: z.coerce.number().int().min(1).max(65535).optional(),
  secure: z.coerce.boolean().optional(),
  user: z.string().max(200).optional().or(z.literal('')),
  pass: z.string().max(500).optional().or(z.literal('')),
  fromEmail: z.string().email().optional().or(z.literal('')),
  smtp: smtpObjectSchema.optional(),
  payments: z.object({
    smtp: smtpObjectSchema.optional(),
  }).optional(),
});

const defaultsObjectSchema = z.object({
  cpuPercent: z.coerce.number().int().min(0).max(1000000).optional(),
  memoryMb: z.coerce.number().int().min(0).max(100000000).optional(),
  diskMb: z.coerce.number().int().min(0).max(100000000).optional(),
  serverSlots: z.coerce.number().int().min(0).max(100000).optional(),
  backups: z.coerce.number().int().min(0).max(100000).optional(),
  allocations: z.coerce.number().int().min(0).max(100000).optional(),
  databases: z.coerce.number().int().min(0).max(100000).optional(),
  coins: z.coerce.number().int().min(0).max(1000000000).optional(),
});

const resourcesSchema = z.object({
  cpuPercent: z.coerce.number().int().min(0).max(1000000).optional(),
  memoryMb: z.coerce.number().int().min(0).max(100000000).optional(),
  diskMb: z.coerce.number().int().min(0).max(100000000).optional(),
  serverSlots: z.coerce.number().int().min(0).max(100000).optional(),
  backups: z.coerce.number().int().min(0).max(100000).optional(),
  allocations: z.coerce.number().int().min(0).max(100000).optional(),
  databases: z.coerce.number().int().min(0).max(100000).optional(),
  coins: z.coerce.number().int().min(0).max(1000000000).optional(),
  defaults: defaultsObjectSchema.optional(),
});

const referralsObjectSchema = z.object({
  referrerCoins: z.coerce.number().int().min(0).max(1000000).optional(),
  referredCoins: z.coerce.number().int().min(0).max(1000000).optional(),
  customCodeMinInvites: z.coerce.number().int().min(0).max(1000000).optional(),
});

const referralsSchema = z.object({
  referrerCoins: z.coerce.number().int().min(0).max(1000000).optional(),
  referredCoins: z.coerce.number().int().min(0).max(1000000).optional(),
  customCodeMinInvites: z.coerce.number().int().min(0).max(1000000).optional(),
  referrals: referralsObjectSchema.optional(),
});

const adsenseObjectSchema = z.object({
  enabled: z.coerce.boolean().optional(),
  publisherId: z
    .string()
    .max(50)
    .regex(/^ca-pub-\d{10,16}$/, 'Invalid publisher ID format')
    .optional()
    .or(z.literal('')),
  adSlots: z
    .object({
      header: z.string().max(100).regex(/^[a-zA-Z0-9_\s-]*$/).optional().or(z.literal('')),
      sidebar: z.string().max(100).regex(/^[a-zA-Z0-9_\s-]*$/).optional().or(z.literal('')),
      footer: z.string().max(100).regex(/^[a-zA-Z0-9_\s-]*$/).optional().or(z.literal('')),
      content: z.string().max(100).regex(/^[a-zA-Z0-9_\s-]*$/).optional().or(z.literal('')),
      mobile: z.string().max(100).regex(/^[a-zA-Z0-9_\s-]*$/).optional().or(z.literal('')),
    })
    .optional(),
  adTypes: z
    .object({
      display: z.coerce.boolean().optional(),
      text: z.coerce.boolean().optional(),
      link: z.coerce.boolean().optional(),
      inFeed: z.coerce.boolean().optional(),
      inArticle: z.coerce.boolean().optional(),
      matchedContent: z.coerce.boolean().optional(),
    })
    .optional(),
});

const adsenseSchema = z.object({
  enabled: z.coerce.boolean().optional(),
  publisherId: z.string().max(50).regex(/^ca-pub-\d{10,16}$/, 'Invalid publisher ID format').optional().or(z.literal('')),
  adSlots: z.object({
    header: z.string().max(100).regex(/^[a-zA-Z0-9_\s-]*$/).optional().or(z.literal('')),
    sidebar: z.string().max(100).regex(/^[a-zA-Z0-9_\s-]*$/).optional().or(z.literal('')),
    footer: z.string().max(100).regex(/^[a-zA-Z0-9_\s-]*$/).optional().or(z.literal('')),
    content: z.string().max(100).regex(/^[a-zA-Z0-9_\s-]*$/).optional().or(z.literal('')),
    mobile: z.string().max(100).regex(/^[a-zA-Z0-9_\s-]*$/).optional().or(z.literal('')),
  }).optional(),
  adTypes: z.object({
    display: z.coerce.boolean().optional(),
    text: z.coerce.boolean().optional(),
    link: z.coerce.boolean().optional(),
    inFeed: z.coerce.boolean().optional(),
    inArticle: z.coerce.boolean().optional(),
    matchedContent: z.coerce.boolean().optional(),
  }).optional(),
  adsense: adsenseObjectSchema.optional(),
});

const paypalObjectSchema = z.object({
  enabled: z.coerce.boolean().optional(),
  sandbox: z.coerce.boolean().optional(),
  clientId: z.string().max(200).optional().or(z.literal('')),
  clientSecret: z.string().max(200).optional().or(z.literal('')),
  webhookId: z.string().max(100).optional().or(z.literal('')),
  returnUrl: z.string().max(1000).optional().or(z.literal('')),
  cancelUrl: z.string().max(1000).optional().or(z.literal('')),
});

const paypalSchema = z.object({
  enabled: z.coerce.boolean().optional(),
  sandbox: z.coerce.boolean().optional(),
  clientId: z.string().max(200).optional().or(z.literal('')),
  clientSecret: z.string().max(200).optional().or(z.literal('')),
  webhookId: z.string().max(100).optional().or(z.literal('')),
  returnUrl: z.string().max(1000).optional().or(z.literal('')),
  cancelUrl: z.string().max(1000).optional().or(z.literal('')),
  paypal: paypalObjectSchema.optional(),
  payments: z.object({
    paypal: paypalObjectSchema.optional(),
  }).optional(),
});

const billingRatesSchema = z.object({
  memoryPerGb: z.coerce.number().min(0).max(100000).optional(),
  cpuPer100Percent: z.coerce.number().min(0).max(100000).optional(),
  diskPerGb: z.coerce.number().min(0).max(100000).optional(),
  backups: z.coerce.number().min(0).max(100000).optional(),
  databases: z.coerce.number().min(0).max(100000).optional(),
  allocations: z.coerce.number().min(0).max(100000).optional(),
});

const billingLimitsSchema = z.object({
  minMemoryMb: z.coerce.number().int().min(128).max(1000000).optional(),
  maxMemoryMb: z.coerce.number().int().min(128).max(1000000).optional(),
  minCpuPercent: z.coerce.number().int().min(10).max(10000).optional(),
  maxCpuPercent: z.coerce.number().int().min(10).max(10000).optional(),
  minDiskMb: z.coerce.number().int().min(100).max(10000000).optional(),
  maxDiskMb: z.coerce.number().int().min(100).max(10000000).optional(),
  maxBackups: z.coerce.number().int().min(0).max(1000).optional(),
  maxDatabases: z.coerce.number().int().min(0).max(1000).optional(),
  maxAllocations: z.coerce.number().int().min(1).max(1000).optional(),
});

const billingTopUpSchema = z.object({
  creditsPerCurrencyUnit: z.coerce.number().min(0.01).max(1000000).optional(),
  minAmount: z.coerce.number().min(0.01).max(1000000).optional(),
  maxAmount: z.coerce.number().min(1).max(10000000).optional(),
  presetAmounts: z.array(z.coerce.number().min(0.01).max(1000000)).max(8).optional(),
});

const billingPlansSchema = z.object({
  allowPlanStacking: z.coerce.boolean().optional(),
  showPlanPricing: z.coerce.boolean().optional(),
  autoSuspendOverQuota: z.coerce.boolean().optional(),
  gracePeriodHours: z.coerce.number().int().min(0).max(720).optional(),
});

const billingRenewalSchema = z.object({
  enabled: z.coerce.boolean().optional(),
  intervalHours: z.coerce.number().int().min(1).max(8760).optional(),
  costCoins: z.coerce.number().min(0).max(1000000).optional(),
  graceHours: z.coerce.number().int().min(0).max(720).optional(),
  exemptPremiumUsers: z.coerce.boolean().optional(),
});

const billingObjectSchema = z.object({
  mode: z.enum(['classic', 'hourly']).optional(),
  ratesPerHour: billingRatesSchema.optional(),
  limits: billingLimitsSchema.optional(),
  topUp: billingTopUpSchema.optional(),
  plans: billingPlansSchema.optional(),
  renewal: billingRenewalSchema.optional(),
  convertExistingServers: z.coerce.boolean().optional(),
});

const billingSchema = billingObjectSchema.extend({
  billing: billingObjectSchema.optional(),
});

module.exports = {
  brandSchema,
  localizationSchema,
  authSchema,
  emailSchema,
  resourcesSchema,
  referralsSchema,
  adsenseSchema,
  paypalSchema,
  billingSchema,
};
