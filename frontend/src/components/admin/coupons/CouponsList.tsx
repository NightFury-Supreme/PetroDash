"use client";

import React from "react";
import { Tag } from "lucide-react";
import { useTranslations } from "next-intl";
import { AdminCouponItemRow } from "./AdminCouponItemRow";
import { EmptyState } from "@/components/ui/EmptyState";
import type { AdminCouponItem } from "./types";

interface CouponsListProps {
  coupons: AdminCouponItem[];
  currency?: string;
  onManage: (coupon: AdminCouponItem) => void;
  onDeleteClick?: (coupon: AdminCouponItem) => void;
}

export function CouponsList({
  coupons,
  currency = "USD",
  onManage,
  onDeleteClick,
}: CouponsListProps) {
  const t = useTranslations("Admin.coupons");
  const tCommon = useTranslations("Common");

  if (!coupons?.length) {
    return (
      <EmptyState
        icon={Tag}
        title={t("noCouponsFound")}
        description={t("noCouponsFoundDesc")}
      />
    );
  }

  return (
    <div className="w-full">
      <div className="hidden gap-4 grid-cols-[2fr_1fr_1fr_1fr_100px_60px] border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-fg-faint md:grid">
        <span>{t("couponCode")}</span>
        <span>{t("value")}</span>
        <span>{t("uses")}</span>
        <span>{t("validity")}</span>
        <span>{tCommon("status")}</span>
        <span className="text-end">{tCommon("action")}</span>
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
        {coupons.map((coupon) => (
          <AdminCouponItemRow
            key={coupon.id}
            coupon={coupon}
            currency={currency}
            onManage={onManage}
            onDeleteClick={onDeleteClick}
          />
        ))}
      </div>
    </div>
  );
}

export default CouponsList;
