import { registerClientCache } from '@/utils/clientCaches';
import type { AdminUserDetailData } from './types';

export const REFERRAL_PAGE_SIZE = 5;
export const userDetailCache = new Map<string, AdminUserDetailData>();
export const inFlightDetailRequests = new Map<string, Promise<void>>();
export const inFlightInvoices = new Map<string, Promise<void>>();
export const inFlightActivity = new Map<string, Promise<void>>();

let inFlightPlans: Promise<void> | null = null;

export function getInFlightPlans(): Promise<void> | null {
  return inFlightPlans;
}

export function setInFlightPlans(promise: Promise<void> | null): void {
  inFlightPlans = promise;
}

registerClientCache(() => {
  userDetailCache.clear();
  inFlightDetailRequests.clear();
  inFlightInvoices.clear();
  inFlightActivity.clear();
  inFlightPlans = null;
});
