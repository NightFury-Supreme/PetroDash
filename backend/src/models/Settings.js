const mongoose = require('mongoose');
const { DEFAULT_REFERRALS, DEFAULT_EARN_LINKVERTISE, DEFAULT_EARN_DISCORD, DEFAULT_RATES_PER_HOUR } = require('../lib/economyDefaults');
const { encryptPathsOnObject, encryptUpdatePayload } = require('../lib/crypto');
const { generatePublicId } = require('../utils/publicId');

const DiscordEarnServerSchema = new mongoose.Schema(
  {
    id: { type: String, default: () => generatePublicId('discordServer') },
    name: { type: String, default: '' },
    enabled: { type: Boolean, default: DEFAULT_EARN_DISCORD.enabled },
    coins: { type: Number, default: DEFAULT_EARN_DISCORD.coins },
    inviteUrl: { type: String, default: DEFAULT_EARN_DISCORD.inviteUrl },
    iconUrl: { type: String, default: '' },
    guildId: { type: String, default: DEFAULT_EARN_DISCORD.guildId },
    botToken: { type: String, default: DEFAULT_EARN_DISCORD.botToken },
  },
  { _id: false }
);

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
      discord: {
        enabled: { type: Boolean, default: DEFAULT_EARN_DISCORD.enabled },
        coins: { type: Number, default: DEFAULT_EARN_DISCORD.coins },
        inviteUrl: { type: String, default: DEFAULT_EARN_DISCORD.inviteUrl },
        guildId: { type: String, default: DEFAULT_EARN_DISCORD.guildId },
        botToken: { type: String, default: DEFAULT_EARN_DISCORD.botToken },
      },
      discordServers: { type: [DiscordEarnServerSchema], default: [] },
    },
    auth: {
      emailLogin: { type: Boolean, default: true },
      emailVerification: { type: Boolean, default: false },
      discord: {
        enabled: { type: Boolean, default: false },
        autoJoin: { type: Boolean, default: false },
        clientId: { type: String, default: '' },
        clientSecret: { type: String, default: '' },
        botToken: { type: String, default: '' },
        guildId: { type: String, default: '' },
      },
      google: {
        enabled: { type: Boolean, default: false },
        clientId: { type: String, default: '' },
        clientSecret: { type: String, default: '' },
      },
    },
    localization: {
      currency: { type: String, default: 'USD' },
      timezone: { type: String, default: 'UTC' },
      multiCurrency: {
        enabled: { type: Boolean, default: true },
        autoUpdateRates: { type: Boolean, default: true },
        fxMarkupPercent: { type: Number, default: 0, min: 0, max: 25 },
        roundingMode: { type: String, enum: ['standard', 'nearest_integer', 'ending_99'], default: 'standard' },
        countryDetection: { type: Boolean, default: true },
        enabledCurrencies: { type: [String], default: ['USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'JPY'] },
        currencyGateways: { type: mongoose.Schema.Types.Mixed, default: {} },
        manualRates: { type: mongoose.Schema.Types.Mixed, default: {} },
        cachedRates: { type: mongoose.Schema.Types.Mixed, default: {} },
        ratesBaseCurrency: { type: String, default: 'USD' },
        ratesUpdatedAt: { type: Date, default: null },
        ratesSource: { type: String, default: '' },
      },
    },
    payments: {
      invoice: {
        businessName: { type: String, default: '' },
        businessAddress: { type: String, default: '' },
        businessVatId: { type: String, default: '' },
        invoicePrefix: { type: String, default: '' },
        taxRatePercent: { type: Number, default: 0 },
        taxLabel: { type: String, default: '' },
        currencyLocale: { type: String, default: '' },
      },
      paypal: {
        enabled: { type: Boolean, default: false },
        sandbox: { type: Boolean, default: false },
        clientId: { type: String, default: '' },
        clientSecret: { type: String, default: '' },
        returnUrl: { type: String, default: '' },
        cancelUrl: { type: String, default: '' },
        webhookId: { type: String, default: '' },
        subscriptionProductId: { type: String, default: '' },
        subscriptionSandboxProductId: { type: String, default: '' },
        businessName: { type: String, default: '' },
        businessAddress: { type: String, default: '' },
        businessVatId: { type: String, default: '' },
        invoicePrefix: { type: String, default: 'INV-' },
        taxRatePercent: { type: Number, default: 0 },
        taxLabel: { type: String, default: 'Tax' },
        currencyLocale: { type: String, default: 'en-US' },
      },
      razorpay: {
        enabled: { type: Boolean, default: false },
        sandbox: { type: Boolean, default: false },
        keyId: { type: String, default: '' },
        keySecret: { type: String, default: '' },
        webhookSecret: { type: String, default: '' },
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
    legal: {
      termsContent: { type: String, default: '' },
      termsTranslations: { type: Map, of: String, default: {} },
      termsUpdatedAt: { type: Date, default: null },
      privacyContent: { type: String, default: '' },
      privacyTranslations: { type: Map, of: String, default: {} },
      privacyUpdatedAt: { type: Date, default: null },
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
    serverPurge: {
      enabled: { type: Boolean, default: false },
      afterHours: { type: Number, default: 72, min: 1, max: 8760 },
      includeReasons: {
        manual: { type: Boolean, default: true },
        renewalExpired: { type: Boolean, default: true },
        accountBanned: { type: Boolean, default: false },
        compliance: { type: Boolean, default: true },
      },
      notifyOwners: { type: Boolean, default: true },
      lastAutoPurgeAt: { type: Date, default: null },
      lastAutoPurgeCount: { type: Number, default: 0 },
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
        subscriptionsEnabled: { type: Boolean, default: false },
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
    if (section === 'earn' && fields) {
      if (fields.linkvertise?.antiBypassToken !== undefined) {
        this.earn.linkvertise.antiBypassToken = fields.linkvertise.antiBypassToken;
      }
      if (fields.discord?.botToken !== undefined) {
        this.earn.discord.botToken = fields.discord.botToken;
      }
      if (Array.isArray(fields.discordServers) && Array.isArray(this.earn.discordServers)) {
        for (let i = 0; i < fields.discordServers.length; i += 1) {
          if (fields.discordServers[i]?.botToken !== undefined && this.earn.discordServers[i]) {
            this.earn.discordServers[i].botToken = fields.discordServers[i].botToken;
          }
        }
      }
    } else if (section === 'auth' && fields) {
      if (fields.discord?.clientSecret !== undefined) this.auth.discord.clientSecret = fields.discord.clientSecret;
      if (fields.discord?.botToken !== undefined) this.auth.discord.botToken = fields.discord.botToken;
      if (fields.google?.clientSecret !== undefined) this.auth.google.clientSecret = fields.google.clientSecret;
    } else if (section === 'payments' && fields) {
      if (fields.paypal?.clientSecret !== undefined) this.payments.paypal.clientSecret = fields.paypal.clientSecret;
      if (fields.razorpay?.keySecret !== undefined) this.payments.razorpay.keySecret = fields.razorpay.keySecret;
      if (fields.razorpay?.webhookSecret !== undefined) this.payments.razorpay.webhookSecret = fields.razorpay.webhookSecret;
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
