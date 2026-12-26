"use client";

import React from "react";
import { Crown } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { useCurrency } from "@/hooks/useCurrency";
import { useTranslations } from "next-intl";
import { AdminPlanRow, type Plan } from "./AdminPlanRow";

export type { Plan };

interface PlansListProps {
  plans: Plan[];
  deleting: string | null;
  onDelete: (planId: string, planName: string) => Promise<void | boolean>;
  onToggleEnabled: (plan: Plan) => Promise<void>;
  onMakeUnlisted: (plan: Plan) => Promise<void>;
  onMakePublic: (plan: Plan) => Promise<void>;
  onManage?: (planId: string) => void;
}

export function PlansList({
  plans,
  deleting: _deleting,
  onDelete: _onDelete,
  onToggleEnabled: _onToggleEnabled,
  onMakeUnlisted: _onMakeUnlisted,
  onMakePublic: _onMakePublic,
  onManage,
}: PlansListProps) {
  const { currency } = useCurrency();
  const t = useTranslations("Admin.plan");

  if (plans.length === 0) {
    return (
      <EmptyState
        icon={Crown}
        title={t("noPlansYet")}
        description={t("sectionSubtitle")}
      />
    );
  }

  // Group plans by category
  const groupedPlans = plans.reduce((acc, plan) => {
    const cat = plan.category as unknown;
    const categoryName =
      typeof cat === 'object' && cat !== null && 'name' in cat
        ? String((cat as { name: unknown }).name || t('uncategorized'))
        : typeof cat === 'string' && cat.trim()
          ? cat
          : t('uncategorized');
    if (!acc[categoryName]) acc[categoryName] = [];
    acc[categoryName].push(plan);
    return acc;
  }, {} as Record<string, Plan[]>);

  const categories = Object.keys(groupedPlans).sort();

  return (
    <div className="w-full space-y-10">
      {categories.map((category) => (
        <div key={category} className="w-full">
          <h2 className="mb-4 px-2 text-xl font-bold text-foreground tracking-tight">
            {category}
          </h2>
          <div className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
            {groupedPlans[category].map((plan) => (
              <AdminPlanRow
                key={plan.id}
                plan={plan}
                currency={currency}
                onManage={() => onManage?.(plan.id)}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
