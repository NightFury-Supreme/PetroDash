'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { FieldLabel, PLAN_INPUT_CLASS } from './PlanFormFields';

interface PlanResourceFieldsProps {
  productContent: {
    recurrentResources: {
      cpuPercent: number | string;
      memoryMb: number | string;
      diskMb: number | string;
    };
    backups: number | string;
    databases: number | string;
    additionalAllocations: number | string;
    serverLimit: number | string;
    coins: number | string;
  };
  onInputChange: (field: string, value: string | number | boolean | string[] | null) => void;
}

export function PlanResourceFields({ productContent, onInputChange }: PlanResourceFieldsProps) {
  const t = useTranslations('Admin.plan');
  const parseIntOrEmpty = (raw: string) => (raw === '' ? '' : parseInt(raw, 10));

  return (
    <section className="space-y-6">
      <div className="space-y-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
          {t('computeResources')}
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <FieldLabel>{t('cpuLimit')} <span className="text-red-500">*</span></FieldLabel>
            <input
              type="number"
              value={productContent.recurrentResources.cpuPercent}
              onChange={(e) => onInputChange('productContent.recurrentResources.cpuPercent', parseIntOrEmpty(e.target.value))}
              className={`${PLAN_INPUT_CLASS} tabular-nums`}
              min="0"
              step="1"
            />
          </div>
          <div>
            <FieldLabel>{t('memoryLimit')} <span className="text-red-500">*</span></FieldLabel>
            <input
              type="number"
              value={productContent.recurrentResources.memoryMb}
              onChange={(e) => onInputChange('productContent.recurrentResources.memoryMb', parseIntOrEmpty(e.target.value))}
              className={`${PLAN_INPUT_CLASS} tabular-nums`}
              min="0"
            />
          </div>
          <div>
            <FieldLabel>{t('diskLimit')} <span className="text-red-500">*</span></FieldLabel>
            <input
              type="number"
              value={productContent.recurrentResources.diskMb}
              onChange={(e) => onInputChange('productContent.recurrentResources.diskMb', parseIntOrEmpty(e.target.value))}
              className={`${PLAN_INPUT_CLASS} tabular-nums`}
              min="0"
            />
          </div>
        </div>
      </div>

      <div className="space-y-4 border-t border-foreground/[0.06] pt-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
          {t('instanceQuotas')}
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel>{t('serverLimit')} <span className="text-red-500">*</span></FieldLabel>
            <input
              type="number"
              value={productContent.serverLimit}
              onChange={(e) => onInputChange('productContent.serverLimit', parseIntOrEmpty(e.target.value))}
              className={`${PLAN_INPUT_CLASS} tabular-nums`}
              min="1"
            />
          </div>
          <div>
            <FieldLabel>{t('databaseLimit')} <span className="text-red-500">*</span></FieldLabel>
            <input
              type="number"
              value={productContent.databases}
              onChange={(e) => onInputChange('productContent.databases', parseIntOrEmpty(e.target.value))}
              className={`${PLAN_INPUT_CLASS} tabular-nums`}
              min="0"
            />
          </div>
          <div>
            <FieldLabel>{t('backupLimit')} <span className="text-red-500">*</span></FieldLabel>
            <input
              type="number"
              value={productContent.backups}
              onChange={(e) => onInputChange('productContent.backups', parseIntOrEmpty(e.target.value))}
              className={`${PLAN_INPUT_CLASS} tabular-nums`}
              min="0"
            />
          </div>
          <div>
            <FieldLabel>{t('allocationLimit')}</FieldLabel>
            <input
              type="number"
              value={productContent.additionalAllocations}
              onChange={(e) => onInputChange('productContent.additionalAllocations', parseIntOrEmpty(e.target.value))}
              className={`${PLAN_INPUT_CLASS} tabular-nums`}
              min="0"
            />
          </div>
        </div>
      </div>

      <div className="space-y-4 border-t border-foreground/[0.06] pt-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
          {t('rewardsSection')}
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel>{t('coins')}</FieldLabel>
            <input
              type="number"
              value={productContent.coins}
              onChange={(e) => onInputChange('productContent.coins', parseIntOrEmpty(e.target.value))}
              className={`${PLAN_INPUT_CLASS} tabular-nums`}
              min="0"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
