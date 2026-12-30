import { DEFAULT_BILLING_CONFIG, normalizeBillingMode, type BillingConfig } from './billing';
import type { AdSenseSettings } from '@/components/ads/adTypes';

export interface BrandingConfig {
  siteName: string;
  siteIcon: string;
}

export interface LocalizationConfig {
  currency: string;
  timezone?: string;
  multiCurrencyEnabled?: boolean;
  countryDetection?: boolean;
}

export interface AuthConfig {
  emailLogin: boolean;
  emailVerification: boolean;
  discord: {
    enabled: boolean;
  };
  google: {
    enabled: boolean;
  };
}

export interface EarnConfig {
  enabled: boolean;
}

export interface PaymentGatewaysConfig {
  paypal: { enabled: boolean };
  razorpay: { enabled: boolean; sandbox?: boolean; keyId: string };
}

export interface AppConfig {
  branding: BrandingConfig;
  localization: LocalizationConfig;
  auth: AuthConfig;
  ads: AdSenseSettings;
  earn: EarnConfig;
  payments: PaymentGatewaysConfig;
  billing: BillingConfig;
}

export interface BrandingInfo {
  siteName: string;
  siteIcon: string;
  currency: string;
  earnEnabled: boolean;
  emailVerification: boolean;
}

export interface RawConfigPayload {
  branding?: Partial<BrandingConfig>;
  localization?: Partial<LocalizationConfig>;
  auth?: {
    emailLogin?: boolean;
    emailVerification?: boolean;
    discord?: { enabled?: boolean };
    google?: { enabled?: boolean };
  };
  ads?: Partial<AdSenseSettings>;
  earn?: { enabled?: boolean };
  payments?: {
    paypal?: { enabled?: boolean };
    razorpay?: { enabled?: boolean; sandbox?: boolean; keyId?: string };
  };
  billing?: {
    mode?: string;
    currency?: string;
    ratesPerHour?: Partial<BillingConfig['ratesPerHour']>;
    limits?: Partial<BillingConfig['limits']>;
    topUp?: Partial<BillingConfig['topUp']>;
    plans?: Partial<BillingConfig['plans']>;
    renewal?: Partial<BillingConfig['renewal']>;
  };
}

export const DEFAULT_CONFIG: AppConfig = {
  branding: {
    siteName: 'PteroDash',
    siteIcon: '',
  },
  localization: {
    currency: 'USD',
    timezone: '',
    multiCurrencyEnabled: true,
    countryDetection: true,
  },
  auth: {
    emailLogin: true,
    emailVerification: false,
    discord: { enabled: false },
    google: { enabled: false },
  },
  ads: {
    enabled: false,
    publisherId: '',
    adSlots: { header: '', sidebar: '', footer: '', content: '', mobile: '' },
    adTypes: { display: true, text: true, link: true, inFeed: false, inArticle: false, matchedContent: false },
  },
  earn: {
    enabled: false,
  },
  payments: {
    paypal: { enabled: false },
    razorpay: { enabled: false, sandbox: false, keyId: '' },
  },
  billing: DEFAULT_BILLING_CONFIG,
};

function normalizeBilling(raw: RawConfigPayload['billing'], currency: string): BillingConfig {
  if (!raw?.mode) {
    return { ...DEFAULT_BILLING_CONFIG, currency };
  }
  return {
    mode: normalizeBillingMode(raw.mode),
    currency,
    ratesPerHour: { ...DEFAULT_BILLING_CONFIG.ratesPerHour, ...(raw.ratesPerHour || {}) },
    limits: { ...DEFAULT_BILLING_CONFIG.limits, ...(raw.limits || {}) },
    topUp: { ...DEFAULT_BILLING_CONFIG.topUp, ...(raw.topUp || {}) },
    plans: { ...DEFAULT_BILLING_CONFIG.plans, ...(raw.plans || {}) },
    renewal: { ...DEFAULT_BILLING_CONFIG.renewal, ...(raw.renewal || {}) },
  };
}

export function normalizeConfigPayload(data: RawConfigPayload): AppConfig {
  const currency = (data.localization?.currency || 'USD').toUpperCase();
  return {
    branding: {
      siteName: data.branding?.siteName || 'PteroDash',
      siteIcon: data.branding?.siteIcon || '',
    },
    localization: {
      currency,
      timezone: data.localization?.timezone || '',
      multiCurrencyEnabled: data.localization?.multiCurrencyEnabled ?? true,
      countryDetection: data.localization?.countryDetection ?? true,
    },
    auth: {
      emailLogin: data.auth?.emailLogin ?? true,
      emailVerification: data.auth?.emailVerification ?? false,
      discord: { enabled: Boolean(data.auth?.discord?.enabled) },
      google: { enabled: Boolean(data.auth?.google?.enabled) },
    },
    ads: {
      enabled: Boolean(data.ads?.enabled),
      publisherId: data.ads?.publisherId || '',
      adSlots: {
        header: data.ads?.adSlots?.header || '',
        sidebar: data.ads?.adSlots?.sidebar || '',
        footer: data.ads?.adSlots?.footer || '',
        content: data.ads?.adSlots?.content || '',
        mobile: data.ads?.adSlots?.mobile || '',
      },
      adTypes: {
        display: data.ads?.adTypes?.display ?? true,
        text: data.ads?.adTypes?.text ?? true,
        link: data.ads?.adTypes?.link ?? true,
        inFeed: data.ads?.adTypes?.inFeed ?? false,
        inArticle: data.ads?.adTypes?.inArticle ?? false,
        matchedContent: data.ads?.adTypes?.matchedContent ?? false,
      },
    },
    earn: {
      enabled: Boolean(data.earn?.enabled),
    },
    payments: {
      paypal: { enabled: Boolean(data.payments?.paypal?.enabled) },
      razorpay: {
        enabled: Boolean(data.payments?.razorpay?.enabled),
        sandbox: Boolean(data.payments?.razorpay?.sandbox),
        keyId: String(data.payments?.razorpay?.keyId || ''),
      },
    },
    billing: normalizeBilling(data.billing, currency),
  };
}
