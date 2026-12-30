import type { LogEntry } from '@/components/ui/SharedLogsTable';
import type { AdminSubRow } from '@/components/admin/billing/AdminBillingSubscriptionRow';

export interface UserResources {
  cpuPercent?: number;
  memoryMb?: number;
  diskMb?: number;
  serverLimit?: number;
  backups?: number;
  databases?: number;
  additionalAllocations?: number;
  [key: string]: number | undefined;
}

export interface UserBanData {
  isBanned: boolean;
  reason?: string;
  until?: string | null;
}

export interface AdminUserListItem {
  id: string;
  username: string;
  email: string;
  role: 'user' | 'admin' | string;
  coins?: number;
  profilePicture?: string;
  serverCount?: number;
  createdAt: string;
  ban?: UserBanData;
  resources?: UserResources;
  [key: string]: unknown;
}

export interface LinkedSubscriptionSummary {
  id: string;
  provider: 'paypal' | 'razorpay';
  providerSubscriptionId: string;
  billingCycle: string;
  status: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd?: string | null;
}

export interface UserPlanItem {
  id?: string;
  planId?: string | {
    id?: string;
    name?: string;
    pricePerMonth?: number;
    pricePerYear?: number;
    billingOptions?: { renewable?: boolean; nonRenewable?: boolean; lifetime?: boolean };
    availableBillingCycles?: string[];
    productContent?: {
      recurrentResources?: { cpuPercent?: number; memoryMb?: number; diskMb?: number };
      serverLimit?: number;
      databases?: number;
      backups?: number;
      additionalAllocations?: number;
      coins?: number;
    };
  };
  purchaseDate?: string;
  billingCycle?: string;
  isLifetime?: boolean;
  amount?: number;
  currency?: string;
  expiresAt?: string | null;
  status?: string;
  linkedSubscription?: LinkedSubscriptionSummary | null;
  [key: string]: unknown;
}

export interface UserReferralData {
  code: string;
  coinsEarned: number;
  referredCount: number;
  referredUsers: Array<{
    id?: string;
    username?: string;
    email?: string;
    createdAt?: string;
  }>;
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
}

export interface UserFormData {
  id?: string;
  username?: string;
  email?: string;
  role?: string;
  coins?: number;
  referralCode?: string;
  resources?: UserResources;
  ban?: UserBanData;
  emailVerified?: boolean;
  tfaEnabled?: boolean;
  hasPassword?: boolean;
  oauthProviders?: Record<string, { id?: string; username?: string; email?: string; name?: string } | undefined>;
  [key: string]: unknown;
}

export interface AdminUserSession {
  id: string;
  device: string;
  deviceType: string;
  browser: string;
  ip: string;
  location?: string;
  lastActive: string;
  createdAt?: string;
  current?: boolean;
}

export interface InvoiceItem {
  id?: string;
  amount: number;
  status: string;
  createdAt: string;
  [key: string]: unknown;
}

export type ActivityLogItem = LogEntry;

export interface AdminUserDetailData {
  user: UserFormData;
  servers?: Array<{
    id?: string;
    name?: string;
    identifier?: string;
    status?: string;
    [key: string]: unknown;
  }>;
  plans?: UserPlanItem[];
  subscriptions?: AdminSubRow[];
  referral?: UserReferralData;
  referrals?: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    items: Array<Record<string, unknown>>;
  };
  ban?: UserBanData;
  [key: string]: unknown;
}
