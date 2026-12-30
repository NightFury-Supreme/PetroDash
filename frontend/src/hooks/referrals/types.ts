export type ReferralStatus = "Earned" | "Pending";
export type ReferralStatusKey = "earned" | "pending";

export interface ReferralUser {
  readonly name: string;
  readonly email: string;
  readonly joinedAt: string;
  readonly joinedAtIso?: string;
  readonly reward: number;
  readonly status: ReferralStatus;
  readonly statusKey?: ReferralStatusKey;
}

export interface ReferralStats {
  coinsEarned: number;
  code: string;
  link: string;
  canCustomize: boolean;
  minInvites: number;
  referredCount: number;
  referrerCoins: number;
}

export interface ReferralUsersPage {
  users: ReferralUser[];
  total: number;
}

export type SaveStatus = "idle" | "loading" | "success" | "error";
