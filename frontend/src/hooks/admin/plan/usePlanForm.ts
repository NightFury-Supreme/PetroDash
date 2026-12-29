import { fetchWithRetry } from "@/utils/fetchWithRetry";
import { extractApiErrorCode } from "@/utils/api/parseApiError";
import { useState, useCallback } from 'react';
import { PlanFormData, UsePlanFormReturn, initialFormData } from './types';
import { isValidPlanPrice } from './planApi';

export * from './types';

export function usePlanForm(): UsePlanFormReturn {
  const [loading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormDataState] = useState<PlanFormData>(initialFormData);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const handleInputChange = useCallback((field: string, value: string | number | boolean | string[] | null) => {
    setFormDataState(prev => {
      if (field.includes('.')) {
        const parts = field.split('.');
        const record = prev as unknown as Record<string, Record<string, Record<string, unknown>>>;
        if (parts.length === 2) {
          const [parent, child] = parts;
          return {
            ...prev,
            [parent]: {
              ...record[parent],
              [child]: value
            }
          };
        } else if (parts.length === 3) {
          const [parent, child, grandchild] = parts;
          return {
            ...prev,
            [parent]: {
              ...record[parent],
              [child]: {
                ...record[parent]?.[child],
                [grandchild]: value
              }
            }
          };
        }
      }
      return { ...prev, [field]: value };
    });
  }, []);

  const setFormData = useCallback((data: Partial<PlanFormData>) => {
    setFormDataState(prev => ({ ...prev, ...data }));
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const resetForm = useCallback(() => {
    setFormDataState(initialFormData);
    setError(null);
    setValidationErrors({});
  }, []);

  const isFormValid = Object.keys(validationErrors).length === 0;

  const handleSubmit = useCallback(async () => {
    const errors: Record<string, string> = {};
  
    if (!formData.name.trim()) {
      errors.name = 'Plan name is required';
    }
    
    if (!formData.description.trim()) {
      errors.description = 'Description is required';
    }
    
    if (!formData.category.trim()) {
      errors.category = 'Category is required';
    }
    
    if (!isValidPlanPrice(formData.pricePerMonth)) {
      errors.pricePerMonth = formData.billingOptions.lifetime
        ? 'Price must be 0 or greater'
        : 'Monthly price must be 0 or greater';
    }
    
    if (formData.productContent.recurrentResources.cpuPercent < 0) {
      errors.cpuPercent = 'CPU percentage must be 0 or greater';
    }
    
    if (formData.productContent.recurrentResources.memoryMb < 0) {
      errors.memoryMb = 'Memory must be 0 or greater';
    }
    
    if (formData.productContent.recurrentResources.diskMb < 0) {
      errors.diskMb = 'Disk must be 0 or greater';
    }
    
    if (formData.productContent.backups < 0) {
      errors.backups = 'Backups must be 0 or greater';
    }
    
    if (formData.productContent.databases < 0) {
      errors.databases = 'Databases must be 0 or greater';
    }
    
    if (formData.productContent.serverLimit < 1) {
      errors.serverLimit = 'Server limit must be 1 or greater';
    }
    
    if (!formData.billingOptions.lifetime && formData.availableBillingCycles.length === 0) {
      errors.billingCycles = 'Please select at least one billing cycle';
    }

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      setError('Please fix validation errors before submitting');
      throw new Error('Please fix validation errors before submitting');
    }

    setValidationErrors({});

    try {
      setSaving(true);
      setError(null);

      const token = localStorage.getItem('auth_token');
      if (!token) {
        throw new Error('Authentication required');
      }

      const submitData = {
        name: formData.name,
        description: formData.description,
        strikeThroughPrice: formData.strikeThroughPrice,
        pricePerMonth: formData.pricePerMonth,
        pricePerYear: formData.pricePerYear,
        visibility: formData.visibility,
        availableAt: formData.availableAt ? new Date(formData.availableAt).toISOString() : undefined,
        availableUntil: formData.availableUntil ? new Date(formData.availableUntil).toISOString() : undefined,
        stock: formData.stock,
        limitPerCustomer: formData.limitPerCustomer,
        category: formData.category,
        redirectionLink: formData.redirectionLink,
        billingOptions: { ...formData.billingOptions },
        availableBillingCycles: formData.billingOptions.lifetime ? [] : [...formData.availableBillingCycles],
        billingCycleDiscounts: formData.billingOptions.lifetime
          ? { quarterly: 0, semiAnnual: 0, annual: 0 }
          : {
              quarterly: Number(formData.billingCycleDiscounts?.quarterly || 0),
              semiAnnual: Number(formData.billingCycleDiscounts?.semiAnnual || 0),
              annual: Number(formData.billingCycleDiscounts?.annual || 0),
            },
        productContent: {
          recurrentResources: {
            cpuPercent: formData.productContent.recurrentResources.cpuPercent,
            memoryMb: formData.productContent.recurrentResources.memoryMb,
            diskMb: formData.productContent.recurrentResources.diskMb,
          },
          additionalAllocations: formData.productContent.additionalAllocations,
          databases: formData.productContent.databases,
          backups: formData.productContent.backups,
          coins: formData.productContent.coins,
          serverLimit: formData.productContent.serverLimit,
        },
        staffNotes: formData.staffNotes,
        popular: formData.popular,
        sortOrder: formData.sortOrder,
      };

      const response = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/plans`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(submitData)
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(extractApiErrorCode(errorData, 'ERR_PLAN_CREATE_FAILED'));
      }

      return await response.json();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'ERR_PLAN_CREATE_FAILED');
      throw err;
    } finally {
      setSaving(false);
    }
  }, [formData]);

  return {
    loading,
    saving,
    error,
    formData,
    eggs: [],
    locations: [],
    setFormData,
    handleInputChange,
    handleSubmit,
    clearError,
    resetForm,
    isFormValid,
    validationErrors,
  };
}
