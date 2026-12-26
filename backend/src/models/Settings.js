const mongoose = require('mongoose');
const { DEFAULT_REFERRALS, DEFAULT_EARN_LINKVERTISE, DEFAULT_RATES_PER_HOUR } = require('../lib/economyDefaults');
const { encryptPathsOnObject, encryptUpdatePayload } = require('../lib/crypto');

const SettingsSchema = new mongoose.Schema(
  {
    siteName: { type: String, default: 'PteroDash' },
    siteIcon: { type: String, default: '' },
    referrals: {
      referrerCoins: { type: Number, default: DEFAULT_REFERRALS.referrerCoins },
      referredCoins: { type: Number, default: DEFAULT_REFERRALS.referredCoins },
      customCodeMinInvites: { type: Number, default: DEFAULT_REFERRALS.customCodeMinInvites },
    },
    earn: {
      linkvertise: {
        enabled: { type: Boolean, default: DEFAULT_EARN_LINKVERTISE.enabled },
        coins: { type: Number, default: DEFAULT_EARN_LINKVERTISE.coins },
        cooldownSeconds: { type: Number, default: DEFAULT_EARN_LINKVERTISE.cooldownSeconds },
        waitSeconds: { type: Number, default: DEFAULT_EARN_LINKVERTISE.waitSeconds },
        maxClaimsPerDay: { type: Number, default: DEFAULT_EARN_LINKVERTISE.maxClaimsPerDay },
        url: { type: String, default: DEFAULT_EARN_LINKVERTISE.url },
        antiBypassToken: { type: String, default: DEFAULT_EARN_LINKVERTISE.antiBypassToken },
      },
    },
    auth: {
      emailLogin: { type: Boolean, default: true },
      emailVerification: { type: Boolean, default: false },
      discord: {
        enabled: { type: Boolean, default: false },
        autoJoin: { type: Boolean, default: false },
        clientId: { type: String, default: '' },
        clientSecret: { type: String, default: '' },
        redirectUri: { type: String, default: '' },
        botToken: { type: String, default: '' },
        guildId: { type: String, default: '' },
      },
      google: {
        enabled: { type: Boolean, default: false },
        clientId: { type: String, default: '' },
        clientSecret: { type: String, default: '' },
        redirectUri: { type: String, default: '' },
      },
    },
    localization: {
      currency: { type: String, default: 'USD' },
      timezone: { type: String, default: 'UTC' },
    },
    payments: {
      paypal: {
        enabled: { type: Boolean, default: false },
        sandbox: { type: Boolean, default: false },
        clientId: { type: String, default: '' },
        clientSecret: { type: String, default: '' },
        returnUrl: { type: String, default: '' },
        cancelUrl: { type: String, default: '' },
        webhookId: { type: String, default: '' },
        businessName: { type: String, default: '' },
        businessAddress: { type: String, default: '' },
        businessVatId: { type: String, default: '' },
        invoicePrefix: { type: String, default: 'INV-' },
        taxRatePercent: { type: Number, default: 0 },
        taxLabel: { type: String, default: 'Tax' },
        currencyLocale: { type: String, default: 'en-US' },
      },
      smtp: {
        host: { type: String, default: '' },
        port: { type: Number, default: 587 },
        secure: { type: Boolean, default: false },
        user: { type: String, default: '' },
        pass: { type: String, default: '' },
        fromEmail: { type: String, default: '' },
      },
    },
    defaults: {
      cpuPercent: { type: Number, default: 80 },
      memoryMb: { type: Number, default: 2048 },
      diskMb: { type: Number, default: 5120 },
      serverSlots: { type: Number, default: 1 },
      backups: { type: Number, default: 0 },
      allocations: { type: Number, default: 1 },
      databases: { type: Number, default: 0 },
      coins: { type: Number, default: 0 },
    },
    adsense: {
      enabled: { type: Boolean, default: false },
      publisherId: { type: String, default: '' },
      adSlots: {
        header: { type: String, default: '' },
        sidebar: { type: String, default: '' },
        footer: { type: String, default: '' },
        content: { type: String, default: '' },
        mobile: { type: String, default: '' },
      },
      adTypes: {
        display: { type: Boolean, default: true },
        text: { type: Boolean, default: true },
        link: { type: Boolean, default: true },
        inFeed: { type: Boolean, default: false },
        inArticle: { type: Boolean, default: false },
        matchedContent: { type: Boolean, default: false },
      },
    },
    ticketCategories: {
      type: [String],
      default: ['general', 'billing', 'technical', 'abuse', 'account', 'server', 'payment', 'other'],
    },
    updates: {
      autoUpdateEnabled: { type: Boolean, default: false },
      lastCheckAt: { type: Date, default: null },
      lastAutoUpdateAt: { type: Date, default: null },
      lastAutoUpdateVersion: { type: String, default: '' },
    },
    billing: {
      mode: { type: String, enum: ['classic', 'hourly'], default: 'classic' },
      ratesPerHour: {
        memoryPerGb: { type: Number, default: DEFAULT_RATES_PER_HOUR.memoryPerGb, min: 0 },
        cpuPer100Percent: { type: Number, default: DEFAULT_RATES_PER_HOUR.cpuPer100Percent, min: 0 },
        diskPerGb: { type: Number, default: DEFAULT_RATES_PER_HOUR.diskPerGb, min: 0 },
        backups: { type: Number, default: DEFAULT_RATES_PER_HOUR.backups, min: 0 },
        databases: { type: Number, default: DEFAULT_RATES_PER_HOUR.databases, min: 0 },
        allocations: { type: Number, default: DEFAULT_RATES_PER_HOUR.allocations, min: 0 },
      },
      limits: {
        minMemoryMb: { type: Number, default: 256, min: 128 },
        maxMemoryMb: { type: Number, default: 32768, min: 128 },
        minCpuPercent: { type: Number, default: 25, min: 10 },
        maxCpuPercent: { type: Number, default: 800, min: 10 },
        minDiskMb: { type: Number, default: 1024, min: 100 },
        maxDiskMb: { type: Number, default: 204800, min: 100 },
        maxBackups: { type: Number, default: 20, min: 0 },
        maxDatabases: { type: Number, default: 20, min: 0 },
        maxAllocations: { type: Number, default: 10, min: 1 },
      },
      topUp: {
        creditsPerCurrencyUnit: { type: Number, default: 100, min: 0.01 },
        minAmount: { type: Number, default: 1, min: 0.01 },
        maxAmount: { type: Number, default: 1000, min: 1 },
        presetAmounts: { type: [Number], default: [5, 10, 25, 50, 100] },
      },
      plans: {
        allowPlanStacking: { type: Boolean, default: true },
        showPlanPricing: { type: Boolean, default: true },
        autoSuspendOverQuota: { type: Boolean, default: true },
        gracePeriodHours: { type: Number, default: 0, min: 0 },
      },
      renewal: {
        enabled: { type: Boolean, default: false },
        intervalHours: { type: Number, default: 168, min: 1 },
        costCoins: { type: Number, default: 50, min: 0 },
        graceHours: { type: Number, default: 24, min: 0 },
        exemptPremiumUsers: { type: Boolean, default: true },
      },
    },
  },
  { timestamps: true }
);

SettingsSchema.pre('save', function encryptSettingsSecrets() {
  const plain = this.toObject();
  const encrypted = encryptPathsOnObject(plain);
  for (const [section, fields] of Object.entries(encrypted)) {
    if (section === 'earn' && fields?.linkvertise?.antiBypassToken !== undefined) {
      this.earn.linkvertise.antiBypassToken = fields.linkvertise.antiBypassToken;
    } else if (section === 'auth' && fields) {
      if (fields.discord?.clientSecret !== undefined) this.auth.discord.clientSecret = fields.discord.clientSecret;
      if (fields.discord?.botToken !== undefined) this.auth.discord.botToken = fields.discord.botToken;
      if (fields.google?.clientSecret !== undefined) this.auth.google.clientSecret = fields.google.clientSecret;
    } else if (section === 'payments' && fields) {
      if (fields.paypal?.clientSecret !== undefined) this.payments.paypal.clientSecret = fields.paypal.clientSecret;
      if (fields.smtp?.pass !== undefined) this.payments.smtp.pass = fields.smtp.pass;
    }
  }
});

SettingsSchema.pre('findOneAndUpdate', function encryptSettingsUpdate() {
  const update = this.getUpdate();
  if (update) {
    this.setUpdate(encryptUpdatePayload(update));
  }
});

SettingsSchema.pre('updateOne', function encryptSettingsUpdateOne() {
  const update = this.getUpdate();
  if (update) {
    this.setUpdate(encryptUpdatePayload(update));
  }
});

module.exports = mongoose.model('Settings', SettingsSchema);
