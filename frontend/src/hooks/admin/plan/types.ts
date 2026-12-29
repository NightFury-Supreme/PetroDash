export interface PlanFormData {
  name: string;
  description: string;
  strikeThroughPrice: number;
  pricePerMonth: number;
  pricePerYear: number;
  visibility: 'public' | 'unlisted';
  availableAt: string;
  availableUntil: string;
  stock: number;
  limitPerCustomer: number;
  category: string;
  redirectionLink: string;
  billingOptions: {
    renewable: boolean;
    nonRenewable: boolean;
    lifetime: boolean;
  };
  availableBillingCycles: string[];
  billingCycleDiscounts: {
    quarterly: number;
    semiAnnual: number;
    annual: number;
  };
  productContent: {
    recurrentResources: {
      cpuPercent: number;
      memoryMb: number;
      diskMb: number;
    };
    additionalAllocations: number;
    databases: number;
    backups: number;
    coins: number;
    serverLimit: number;
  };
  staffNotes: string;
  popular: boolean;
  sortOrder: number;
}

export interface UsePlanFormReturn {
  loading: boolean;
  saving: boolean;
  error: string | null;
  formData: PlanFormData;
  eggs: Array<{ id: string; name: string; description: string }>;
  locations: Array<{ id: string; name: string; description: string }>;
  setFormData: (data: Partial<PlanFormData>) => void;
  handleInputChange: (field: string, value: string | number | boolean | string[] | null) => void;
  handleSubmit: () => Promise<void>;
  clearError: () => void;
  resetForm: () => void;
  isFormValid: boolean;
  validationErrors: Record<string, string>;
}

export const initialFormData: PlanFormData = {
  name: '',
  description: '',
  strikeThroughPrice: 0,
  pricePerMonth: 0,
  pricePerYear: 0,
  visibility: 'public',
  availableAt: '',
  availableUntil: '',
  stock: 0,
  limitPerCustomer: 1,
  category: '',
  redirectionLink: '',
  billingOptions: {
    renewable: true,
    nonRenewable: false,
    lifetime: false,
  },
  availableBillingCycles: ['monthly'],
  billingCycleDiscounts: {
    quarterly: 0,
    semiAnnual: 0,
    annual: 0,
  },
  productContent: {
    recurrentResources: {
      cpuPercent: 100,
      memoryMb: 1024,
      diskMb: 10240,
    },
    additionalAllocations: 0,
    databases: 1,
    backups: 1,
    coins: 0,
    serverLimit: 1,
  },
  staffNotes: '',
  popular: false,
  sortOrder: 0,
};
