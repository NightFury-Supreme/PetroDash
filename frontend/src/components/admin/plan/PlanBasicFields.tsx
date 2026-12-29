'use client';

import React from 'react';
import { Globe, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { PlanCategorySelect } from './PlanCategorySelect';
import {
  FieldLabel,
  FieldHint,
  PlanInlineToggle,
  PLAN_INPUT_CLASS,
  PLAN_TEXTAREA_CLASS,
} from './PlanFormFields';

interface PlanBasicFieldsProps {
  name: string;
  description?: string;
  category: string;
  visibility?: 'public' | 'unlisted';
  popular: boolean;
  availableAt?: string;
  availableUntil?: string;
  stock: number | string;
  limitPerCustomer: number | string;
  validationErrors?: Record<string, string>;
  initialCategories?: Array<{ id: string; name: string; planCount: number }>;
  onInputChange: (field: string, value: string | number | boolean | string[] | null) => void;
}

export function PlanBasicFields({
  name,
  description,
  category,
  visibility = 'public',
  popular,
  availableAt,
  availableUntil,
  stock,
  limitPerCustomer,
  validationErrors = {},
  initialCategories,
  onInputChange,
}: PlanBasicFieldsProps) {
  const t = useTranslations('Admin.plan');
  const parseIntOrEmpty = (raw: string) => (raw === '' ? '' : parseInt(raw, 10));

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
          {t('basicInfo')}
        </p>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <FieldLabel>{t('planName')} <span className="text-red-500">*</span></FieldLabel>
            <input
              type="text"
              value={name}
              onChange={(e) => onInputChange('name', e.target.value)}
              className={PLAN_INPUT_CLASS}
              placeholder={t('planNamePlaceholder')}
            />
          </div>

          <div>
            <FieldLabel>{t('category')} <span className="text-red-500">*</span></FieldLabel>
            <PlanCategorySelect
              value={category || ''}
              onChange={(v) => onInputChange('category', v)}
              initialCategories={initialCategories}
            />
            {validationErrors.category && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{validationErrors.category}</p>
            )}
          </div>

          <div className="md:col-span-2">
            <FieldLabel>{t('description')} <span className="text-red-500">*</span></FieldLabel>
            <textarea
              value={description || ''}
              onChange={(e) => onInputChange('description', e.target.value)}
              className={PLAN_TEXTAREA_CLASS}
              rows={3}
              placeholder={t('descriptionPlaceholder')}
            />
            {validationErrors.description && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{validationErrors.description}</p>
            )}
          </div>
        </div>

        <div className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
          <div className="flex flex-col gap-2.5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <span className="block text-xs font-medium text-fg-secondary">{t('visibility')}</span>
              <FieldHint>{visibility === 'public' ? t('publicVis') : t('unlistedVis')}</FieldHint>
            </div>
            <PlanInlineToggle<'public' | 'unlisted'>
              value={visibility}
              onChange={(val) => onInputChange('visibility', val)}
              options={[
                { value: 'public', label: t('public'), icon: Globe },
                { value: 'unlisted', label: t('unlisted'), icon: EyeOff },
              ]}
            />
          </div>

          <div className="pt-1">
            <ToggleSwitch
              label={t('markAsPopular')}
              description={t('markAsPopularHint')}
              checked={popular}
              onChange={(checked) => onInputChange('popular', checked)}
            />
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-foreground/[0.06] pt-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
          {t('availabilitySection')}
        </p>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <FieldLabel>{t('validFrom')}</FieldLabel>
            <input
              type="datetime-local"
              value={availableAt ? new Date(availableAt).toISOString().slice(0, 16) : ''}
              onChange={(e) => onInputChange('availableAt', e.target.value ? new Date(e.target.value).toISOString() : null)}
              className={PLAN_INPUT_CLASS}
            />
            <FieldHint>{t('validFromHint')}</FieldHint>
          </div>

          <div>
            <FieldLabel>{t('validUntil')}</FieldLabel>
            <input
              type="datetime-local"
              value={availableUntil ? new Date(availableUntil).toISOString().slice(0, 16) : ''}
              onChange={(e) => onInputChange('availableUntil', e.target.value ? new Date(e.target.value).toISOString() : null)}
              className={PLAN_INPUT_CLASS}
            />
            <FieldHint>{t('validUntilHint')}</FieldHint>
          </div>

          <div>
            <FieldLabel>{t('stockLabel')}</FieldLabel>
            <input
              type="number"
              value={stock}
              onChange={(e) => onInputChange('stock', parseIntOrEmpty(e.target.value))}
              className={`${PLAN_INPUT_CLASS} tabular-nums`}
              min="-1"
            />
            <FieldHint>{t('stockHint')}</FieldHint>
          </div>

          <div>
            <FieldLabel>{t('limitPerCustomer')}</FieldLabel>
            <input
              type="number"
              value={limitPerCustomer}
              onChange={(e) => onInputChange('limitPerCustomer', parseIntOrEmpty(e.target.value))}
              className={`${PLAN_INPUT_CLASS} tabular-nums`}
              min="0"
            />
            <FieldHint>{t('limitHint')}</FieldHint>
          </div>
        </div>
      </section>
    </div>
  );
}
