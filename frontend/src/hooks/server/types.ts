import type { BillingRates, ServerBillingInfo } from '@/utils/billing';

export interface ResourceLimits {
  diskMb: number;
  memoryMb: number;
  cpuPercent: number;
  backups: number;
  databases: number;
  allocations: number;
}

export interface CreateResourceLimits extends ResourceLimits {
  serverSlots: number;
}

export interface UserLimits extends ResourceLimits {
  serverSlots?: number;
}


export interface EggOption {
  id: string;
  name: string;
  description: string;
  dockerImage: string;
  category: string;
  categoryName?: string;
  minimumCpu: number;
  minimumMemory: number;
  minimumDisk: number;
  isPlanAllowed?: boolean;
  allowedPlanNames?: string[];
  icon?: string;
  recommended?: boolean;
  hourlyRate?: number;
  serverCount?: number;
}

export interface LocationOption {
  id: string;
  name: string;
  shortCode: string;
  description: string;
  flagUrl: string;
  flag?: string;
  isPlanAllowed?: boolean;
  allowedPlanNames?: string[];
  ping?: number | null;
  hourlyRate?: number;
  serverCount?: number;
  serverLimit?: number;
}

export interface CreateFormData {
  name: string;
  eggId: string;
  locationId: string;
  diskMb: number;
  memoryMb: number;
  cpuPercent: number;
  backups: number;
  databases: number;
  allocations: number;
}

export interface ServerEditData {
  id: string;
  name: string;
  status: string;
  limits: ResourceLimits;
  panelServerId: string;
  createdAt: string;
  updatedAt: string;
  unreachable?: boolean;
  error?: string;
  suspended?: boolean;
  location?: string;
  locationFlag?: string;
  eggName?: string;
  eggIcon?: string;
  uuid?: string;
  suspensionReason?: string | null;
  billing?: ServerBillingInfo;
}

export interface ServerEditFormData extends ResourceLimits {
  name: string;
}

export interface Violations {
  [key: string]: string;
}

export interface UseServerEditReturn {
  loading: boolean;
  server: ServerEditData | null;
  userLimits: UserLimits | null;
  usage: ResourceLimits;
  form: ServerEditFormData;
  violations: Violations;
  error: string | null;
  saving: boolean;
  remaining: ResourceLimits;
  exceeds: Record<keyof ResourceLimits, boolean>;
  isFormValid: boolean;
  setForm: React.Dispatch<React.SetStateAction<ServerEditFormData>>;
  handleSave: (e: React.FormEvent) => Promise<boolean>;
  loadData: () => Promise<void>;
  isServerHourly?: boolean;
  billingRates?: BillingRates;
  coins?: number;
}

