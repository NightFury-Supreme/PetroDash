import type { BillingConfig } from '@/utils/billing';

export interface MultiCurrencyCatalogItem {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  enabled: boolean;
  liveRate: number | null;
  manualRate: number | null;
  effectiveRate: number | null;
  rateSource: 'base' | 'manual' | 'live' | null;
  paypalSupported: boolean;
  razorpaySupported: boolean;
  paypalEnabledForCurrency?: boolean;
  razorpayEnabledForCurrency?: boolean;
  paypalActive: boolean;
  razorpayActive: boolean;
}

export interface MultiCurrencySettings {
  baseCurrency?: string;
  enabled?: boolean;
  autoUpdateRates?: boolean;
  fxMarkupPercent?: number;
  roundingMode?: 'standard' | 'nearest_integer' | 'ending_99';
  countryDetection?: boolean;
  enabledCurrencies?: string[];
  currencyGateways?: Record<string, { paypal?: boolean; razorpay?: boolean }>;
  manualRates?: Record<string, number | null>;
  ratesUpdatedAt?: string | null;
  ratesSource?: string;
  catalog?: MultiCurrencyCatalogItem[];
}

export interface EmailNotificationsConfig {
  billing: boolean;
  subscriptions: boolean;
  servers: boolean;
  reminders: boolean;
  adminActions: boolean;
  security: boolean;
  tickets: boolean;
  rewards: boolean;
}

export interface SmtpSettings {
  enabled?: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass?: string;
  passConfigured?: boolean;
  fromEmail: string;
}

export interface PayPalSettings {
  enabled: boolean;
  sandbox?: boolean;
  clientId: string;
  clientSecret?: string;
  clientSecretConfigured?: boolean;
  webhookId: string;
}

export interface RazorpaySettings {
  enabled: boolean;
  sandbox?: boolean;
  keyId: string;
  keySecret?: string;
  keySecretConfigured?: boolean;
  webhookSecret?: string;
  webhookSecretConfigured?: boolean;
}

export interface Settings {
  siteName: string;
  siteIcon: string;
  smtp?: SmtpSettings;
  notifications?: EmailNotificationsConfig;
  paypal?: PayPalSettings;
  razorpay?: RazorpaySettings;
  payments: {
    smtp: SmtpSettings;
    paypal: PayPalSettings;
    razorpay?: RazorpaySettings;
  };
  localization?: {
    currency: string;
    timezone?: string;
    multiCurrency?: MultiCurrencySettings;
  };
  auth: {
    emailLogin: boolean;
    emailVerification: boolean;
    discord: {
      enabled: boolean;
      autoJoin: boolean;
      clientId: string;
      clientSecret?: string;
      clientSecretConfigured?: boolean;
      botToken?: string;
      botTokenConfigured?: boolean;
      guildId: string;
    };
    google: {
      enabled: boolean;
      clientId: string;
      clientSecret?: string;
      clientSecretConfigured?: boolean;
    };
  };
  defaults: {
    cpuPercent: number;
    memoryMb: number;
    diskMb: number;
    serverSlots: number;
    backups: number;
    allocations: number;
    databases: number;
    coins: number;
  };
  referrals?: { referrerCoins?: number; referredCoins?: number; customCodeMinInvites?: number };
  billing?: BillingConfig;
  adsense?: {
    enabled: boolean;
    publisherId: string;
    adSlots: {
      header: string;
      sidebar: string;
      footer: string;
      content: string;
      mobile: string;
    };
    adTypes: {
      display: boolean;
      text: boolean;
      link: boolean;
      inFeed: boolean;
      inArticle: boolean;
      matchedContent: boolean;
    };
  };
}

export type DeepPartial<T> = {
  [P in keyof T]?: NonNullable<T[P]> extends (infer U)[]
    ? DeepPartial<U>[]
    : NonNullable<T[P]> extends readonly (infer U)[]
    ? readonly DeepPartial<U>[]
    : NonNullable<T[P]> extends object
    ? DeepPartial<NonNullable<T[P]>>
    : T[P];
};

export interface AdminSettingsContentProps {
  settings?: Settings;
  loading?: boolean;
  onSave?: (settings: DeepPartial<Settings>) => Promise<Settings>;
}

export interface TabProps {
  formData: Settings;
  updateFormData: (path: string, value: unknown) => void;
  saveSection: (patch: DeepPartial<Settings>, msg: string) => Promise<void>;
  loading: boolean;
}
