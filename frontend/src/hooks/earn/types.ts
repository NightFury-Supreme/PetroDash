export type EarnMethod = "linkvertise" | "discord";

export interface EarnMethodConfig {
  enabled: boolean;
  coins: number;
  cooldownSeconds?: number;
  waitSeconds?: number;
  maxClaimsPerDay?: number;
  url?: string;
}

export interface DiscordEarnConfig {
  id: string;
  name: string;
  enabled: boolean;
  coins: number;
  inviteUrl: string;
  iconUrl?: string;
  configured: boolean;
}

export interface EarnConfig {
  enabled?: boolean;
  linkvertise: EarnMethodConfig;
  discordServers: DiscordEarnConfig[];
}

export interface EarnMethodStatus {
  state: string;
  sessionId?: string | null;
  rewardCoins?: number;
  availableAt?: string | null;
  cooldownUntil?: string | null;
  retryAfterSeconds?: number;
  todayClaims?: number;
  maxClaimsPerDay?: number;
  remainingToday?: number;
}

export interface DiscordEarnStatus {
  state: "claimed" | "unlinked" | "unconfigured" | "ready";
  linked: boolean;
  discordUsername: string | null;
  claimed: boolean;
  claimedAt: string | null;
  rewardCoins: number;
  configured: boolean;
  oauthEnabled: boolean;
}

export interface EarnApiResponse {
  userCoins?: number;
  coins?: number;
  config: EarnConfig;
  status: {
    linkvertise: EarnMethodStatus;
    discordServers: Record<string, DiscordEarnStatus>;
  };
}

export interface EarnStartResponse {
  sessionId?: string;
  status?: string;
  linkvertise?: {
    url: string;
    sessionSecret?: string;
  };
}
