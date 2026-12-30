"use client";

import React, { useState } from 'react';
import { EditPlanWrapper } from './EditPlanWrapper';
import { NewPlanWrapper } from './NewPlanWrapper';

export interface PlanDrawerProps {
  planId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onSaveSuccess: () => void;
  onDeletePlan: (planId: string, planName: string) => Promise<boolean | void>;
  preloadedCategories?: Array<{ id: string; name: string; planCount: number }>;
}

export function PlanDrawer({
  planId,
  isOpen,
  onClose,
  onSaveSuccess,
  onDeletePlan,
  preloadedCategories,
}: PlanDrawerProps) {
  const [lastPlanId, setLastPlanId] = useState<string | null>(planId);
  const [lastMode, setLastMode] = useState<'new' | 'edit' | null>(isOpen ? (planId ? 'edit' : 'new') : null);
  const [prevOpen, setPrevOpen] = useState(isOpen);
  const [prevPlanId, setPrevPlanId] = useState(planId);

  if (prevOpen !== isOpen || prevPlanId !== planId) {
    setPrevOpen(isOpen);
    setPrevPlanId(planId);
    if (isOpen) {
      setLastMode(planId ? 'edit' : 'new');
      setLastPlanId(planId);
    }
  }

  return (
    <>
      {lastMode === 'edit' && lastPlanId && (
        <EditPlanWrapper
          isOpen={isOpen && Boolean(planId)}
          planId={lastPlanId}
          onClose={onClose}
          onSaveSuccess={onSaveSuccess}
          onDeletePlan={onDeletePlan}
          preloadedCategories={preloadedCategories}
        />
      )}
      {lastMode === 'new' && (
        <NewPlanWrapper
          isOpen={isOpen && !planId}
          onClose={onClose}
          onSaveSuccess={onSaveSuccess}
          preloadedCategories={preloadedCategories}
        />
      )}
    </>
  );
}

export { EditPlanWrapper, NewPlanWrapper };
