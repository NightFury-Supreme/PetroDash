const { z } = require('zod');
const { isValidLegalLocale } = require('../../../config/legalDefaults');
const { strictBoolean, safeUrlOrRelativeSchema } = require('../../../lib/zodHelpers');
const { multiCurrencySchema } = require('../../currency/currency.schema');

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
  } catch {
    return false;
  }
};

const localizationFields = {
  currency: z.string().trim().toUpperCase().min(3).max(3).optional(),
  timezone: z.string().refine(timezoneRefinement, 'Invalid IANA timezone').optional(),
  multiCurrency: multiCurrencySchema.optional(),
};
const localizationSchema = z.object({ ...localizationFields, localization: z.object(localizationFields).optional() });

const discordSchema = z.object({
  enabled: strictBoolean.optional(),
  autoJoin: strictBoolean.optional(),
  clientId: z.string().max(200).optional().or(z.literal('')),
  clientSecret: z.string().max(200).optional().or(z.literal('')),
  botToken: z.string().max(200).optional().or(z.literal('')),
  guildId: z.string().max(50).optional().or(z.literal('')),
});

const googleSchema = z.object({
  enabled: strictBoolean.optional(),
  clientId: z.string().max(200).optional().or(z.literal('')),
  clientSecret: z.string().max(200).optional().or(z.literal('')),
});

const authFields = {
  emailLogin: strictBoolean.optional(),
  emailVerification: strictBoolean.optional(),
  discord: discordSchema.optional(),
  google: googleSchema.optional(),
};
const authSchema = z.object({ ...authFields, auth: z.object(authFields).optional() });

const smtpFields = {
  enabled: strictBoolean.optional(),
  host: z.string().trim().min(1).max(200).optional().or(z.literal('')),
  port: z.coerce.number().int().min(1).max(65535).optional(),
  secure: strictBoolean.optional(),
  user: z.string().trim().max(200).optional().or(z.literal('')),
  pass: z.string().trim().max(500).optional().or(z.literal('')),
  fromEmail: z.string().trim().email().optional().or(z.literal('')),
};
const emailNotificationsSchema = z.object({
  billing: strictBoolean.optional(),
  subscriptions: strictBoolean.optional(),
  servers: strictBoolean.optional(),
  reminders: strictBoolean.optional(),
  adminActions: strictBoolean.optional(),
  security: strictBoolean.optional(),
  tickets: strictBoolean.optional(),
  rewards: strictBoolean.optional(),
});
const smtpObjectSchema = z.object(smtpFields);
const emailSchema = z.object({
  ...smtpFields,
  smtp: smtpObjectSchema.optional(),
  notifications: emailNotificationsSchema.optional(),
  payments: z.object({ smtp: smtpObjectSchema.optional() }).optional(),
});

const defaultResourceFields = {
  cpuPercent: z.coerce.number().int().min(0).max(1000000).optional(),
  memoryMb: z.coerce.number().int().min(0).max(100000000).optional(),
  diskMb: z.coerce.number().int().min(0).max(100000000).optional(),
  serverSlots: z.coerce.number().int().min(0).max(100000).optional(),
  backups: z.coerce.number().int().min(0).max(100000).optional(),
  allocations: z.coerce.number().int().min(0).max(100000).optional(),
  databases: z.coerce.number().int().min(0).max(100000).optional(),
  coins: z.coerce.number().int().min(0).max(1000000000).optional(),
};
const resourcesSchema = z.object({ ...defaultResourceFields, defaults: z.object(defaultResourceFields).optional() });

const referralFields = {
  referrerCoins: z.coerce.number().int().min(0).max(1000000).optional(),
  referredCoins: z.coerce.number().int().min(0).max(1000000).optional(),
  customCodeMinInvites: z.coerce.number().int().min(0).max(1000000).optional(),
};
const referralsSchema = z.object({ ...referralFields, referrals: z.object(referralFields).optional() });

const adsenseFields = {
  enabled: strictBoolean.optional(),
  publisherId: z.string().max(50).regex(/^ca-pub-\d{10,16}$/, 'Invalid publisher ID format').optional().or(z.literal('')),
  adSlots: z.object({
    header: z.string().max(100).regex(/^[a-zA-Z0-9_\s-]*$/).optional().or(z.literal('')),
    sidebar: z.string().max(100).regex(/^[a-zA-Z0-9_\s-]*$/).optional().or(z.literal('')),
    footer: z.string().max(100).regex(/^[a-zA-Z0-9_\s-]*$/).optional().or(z.literal('')),
    content: z.string().max(100).regex(/^[a-zA-Z0-9_\s-]*$/).optional().or(z.literal('')),
    mobile: z.string().max(100).regex(/^[a-zA-Z0-9_\s-]*$/).optional().or(z.literal('')),
  }).optional(),
  adTypes: z.object({
    display: strictBoolean.optional(),
    text: strictBoolean.optional(),
    link: strictBoolean.optional(),
    inFeed: strictBoolean.optional(),
    inArticle: strictBoolean.optional(),
    matchedContent: strictBoolean.optional(),
  }).optional(),
};
const adsenseSchema = z.object({ ...adsenseFields, adsense: z.object(adsenseFields).optional() });

const paypalFields = {
  enabled: strictBoolean.optional(),
  sandbox: strictBoolean.optional(),
  clientId: z.string().max(200).optional().or(z.literal('')),
  clientSecret: z.string().max(200).optional().or(z.literal('')),
  webhookId: z.string().max(100).optional().or(z.literal('')),
  returnUrl: z.string().max(1000).optional().or(z.literal('')),
  cancelUrl: z.string().max(1000).optional().or(z.literal('')),
};
const paypalObjectSchema = z.object(paypalFields);
const paypalSchema = z.object({
  ...paypalFields,
  paypal: paypalObjectSchema.optional(),
  payments: z.object({ paypal: paypalObjectSchema.optional() }).optional(),
});

const razorpayFields = {
  enabled: strictBoolean.optional(),
  sandbox: strictBoolean.optional(),
  keyId: z.string().trim().max(200).regex(/^(?:|rzp_(test|live)_[A-Za-z0-9]{10,40})$/, 'ERR_RAZORPAY_KEY_ID_INVALID').optional().or(z.literal('')),
  keySecret: z.string().max(200).optional().or(z.literal('')),
  webhookSecret: z.string().max(200).optional().or(z.literal('')),
};
const razorpayObjectSchema = z.object(razorpayFields);
const razorpaySchema = z.object({
  ...razorpayFields,
  razorpay: razorpayObjectSchema.optional(),
  payments: z.object({ razorpay: razorpayObjectSchema.optional() }).optional(),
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
  allowPlanStacking: strictBoolean.optional(),
  showPlanPricing: strictBoolean.optional(),
  autoSuspendOverQuota: strictBoolean.optional(),
  gracePeriodHours: z.coerce.number().int().min(0).max(720).optional(),
  subscriptionsEnabled: strictBoolean.optional(),
});

const billingRenewalSchema = z.object({
  enabled: strictBoolean.optional(),
  intervalHours: z.coerce.number().int().min(1).max(8760).optional(),
  costCoins: z.coerce.number().min(0).max(1000000).optional(),
  graceHours: z.coerce.number().int().min(0).max(720).optional(),
  exemptPremiumUsers: strictBoolean.optional(),
});

const billingObjectSchema = z.object({
  mode: z.enum(['classic', 'hourly']).optional(),
  ratesPerHour: billingRatesSchema.optional(),
  limits: billingLimitsSchema.optional(),
  topUp: billingTopUpSchema.optional(),
  plans: billingPlansSchema.optional(),
  renewal: billingRenewalSchema.optional(),
  convertExistingServers: strictBoolean.optional(),
});

const billingSchema = billingObjectSchema.extend({
  billing: billingObjectSchema.optional(),
});

const legalTranslationsSchema = z.record(z.string(), z.string().max(100000)).superRefine((val, ctx) => {
  for (const key of Object.keys(val)) {
    if (!isValidLegalLocale(key)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Unsupported language code: ${key}`,
        path: [key],
      });
    }
  }
});

const legalFields = {
  termsContent: z.string().max(100000).optional(),
  termsTranslations: legalTranslationsSchema.optional(),
  privacyContent: z.string().max(100000).optional(),
  privacyTranslations: legalTranslationsSchema.optional(),
};
const legalSchema = z.object({
  ...legalFields,
  legal: z.object(legalFields).optional(),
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
  razorpaySchema,
  billingSchema,
  legalSchema,
};
