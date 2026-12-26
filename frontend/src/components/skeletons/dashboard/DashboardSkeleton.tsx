"use client";

import React from "react";
import type { BillingMode } from "@/utils/billing";
import { DashboardHeaderSkeleton } from "./DashboardHeaderSkeleton";
import { DashboardStatsSkeleton } from "./DashboardStatsSkeleton";
import { DashboardStatusSkeleton } from "./DashboardStatusSkeleton";
import { DashboardServersSkeleton } from "./DashboardServersSkeleton";

interface DashboardSkeletonProps {
  isHourly?: boolean;
  mode?: BillingMode | null;
  showRenewalCol?: boolean;
}

export function DashboardSkeleton({ isHourly, mode, showRenewalCol }: DashboardSkeletonProps) {
  return (
    <div className="flex flex-col h-full animate-in fade-in duration-500" aria-busy="true" aria-live="polite">
      <DashboardHeaderSkeleton />
      <DashboardStatsSkeleton isHourly={isHourly} mode={mode} />
      <DashboardStatusSkeleton isHourly={isHourly} mode={mode} />
      <DashboardServersSkeleton rows={4} isHourly={isHourly} mode={mode} showRenewalCol={showRenewalCol} />
    </div>
  );
}

export default DashboardSkeleton;
