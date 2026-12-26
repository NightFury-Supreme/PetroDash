export interface PlatformSettings {
  platformLocationId?: string;
  swapMb?: number;
  blockIoWeight?: number;
  cpuPinning?: string;
}

export interface AdminLocation {
  id: string;
  name: string;
  flag?: string;
  latencyUrl?: string;
  serverLimit?: number;
  hourlyRate?: number;
  serversCount?: number;
  platform?: PlatformSettings;
  allowedPlans?: string[];
  allowedPlanNames?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface LocationFormData {
  name: string;
  flag: string;
  latencyUrl: string;
  serverLimit: string;
  hourlyRate: string;
  platformLocationId: string;
  swapMb: string;
  blockIoWeight: string;
  cpuPinning: string;
  allowedPlans: string[];
}

export interface PlanOption {
  id: string;
  name?: string;
  pricePerMonth?: number;
  currency?: string;
}

export type LocationStep = 'basic' | 'platform' | 'permissions';
