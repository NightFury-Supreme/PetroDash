"use client";

import React from "react";
import { Settings } from "lucide-react";
import { RowActionButton, StatusIndicator } from "@/components/ui";
import { useFormatter, useTranslations } from "next-intl";
import type { AdminCouponItem } from "./types";

interface AdminCouponItemRowProps {
  coupon: AdminCouponItem;
  currency?: string;
  onManage: (coupon: AdminCouponItem) => void;
  onDeleteClick?: (coupon: AdminCouponItem) => void;
}

export function AdminCouponItemRow({
  coupon,
  currency = "USD",
  onManage,
}: AdminCouponItemRowProps) {
  const t = useTranslations("Admin.coupons");
  const tCommon = useTranslations("Common");
  const format = useFormatter();

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return tCommon("noLimit");
    return format.dateTime(new Date(dateStr), { year: "numeric", month: "short", day: "numeric" });
  };

  const [renderedAt] = React.useState(() => Date.now());
  const isExpired = coupon.validUntil && new Date(coupon.validUntil).getTime() < renderedAt;

  return (
    <div className="flex flex-col gap-3 px-4 py-4 sm:px-5 transition hover:bg-foreground/[0.015] md:grid md:grid-cols-[2fr_1fr_1fr_1fr_100px_60px] md:gap-4 md:items-center">
      <div className="flex items-start justify-between gap-3 md:contents">
        <div className="min-w-0">
          <p className="font-mono text-sm font-semibold md:font-medium text-foreground/90 truncate tracking-wide">
            {coupon.code}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 md:hidden">
          <StatusIndicator
            status={isExpired ? "expired" : coupon.enabled ? "enabled" : "disabled"}
            label={isExpired ? t("statusExpired") : coupon.enabled ? t("statusEnabled") : t("statusDisabled")}
            size="sm"
            className="uppercase tracking-wide"
          />
          <RowActionButton
            variant="default"
            onClick={() => onManage(coupon)}
            title={tCommon("manage")}
          >
            <Settings size={15} />
          </RowActionButton>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 md:contents">
        <div className="min-w-0">
          <p className="text-[9px] uppercase tracking-wider text-fg-faint md:hidden">{t("value")}</p>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-1 tabular-nums md:mt-0">
            <span className="text-xs sm:text-sm font-medium md:font-normal text-foreground/90">
              {coupon.type === "percentage" ? `${format.number(coupon.value)}%` : `${format.number(coupon.value)} ${currency}`}
            </span>
            <span className="hidden md:inline text-[10px] text-fg-dim uppercase tracking-wider font-medium">
              {coupon.type === "percentage" ? t("off") : t("discount")}
            </span>
          </div>
        </div>

        <div className="min-w-0">
          <p className="text-[9px] uppercase tracking-wider text-fg-faint md:hidden">{t("uses")}</p>
          <div className="mt-0.5 flex items-baseline gap-1 tabular-nums md:mt-0">
            <span className="text-xs sm:text-sm font-medium md:font-normal text-foreground/90">{format.number(coupon.redeemedCount ?? 0)}</span>
            <span className="text-[11px] sm:text-xs text-fg-dim">
              / {coupon.maxRedemptions ? format.number(coupon.maxRedemptions) : "∞"}
            </span>
          </div>
        </div>

        <div className="min-w-0">
          <p className="text-[9px] uppercase tracking-wider text-fg-faint md:hidden">{t("validity")}</p>
          <span className="mt-0.5 block truncate text-xs font-normal text-fg-secondary md:mt-0">
            {formatDate(coupon.validUntil)}
          </span>
        </div>
      </div>

      <div className="hidden md:flex items-center">
        <StatusIndicator
          status={isExpired ? "expired" : coupon.enabled ? "enabled" : "disabled"}
          label={isExpired ? t("statusExpired") : coupon.enabled ? t("statusEnabled") : t("statusDisabled")}
          size="sm"
          className="uppercase tracking-wide"
        />
      </div>

      <div className="hidden md:flex items-center justify-end">
        <RowActionButton
          variant="default"
          onClick={() => onManage(coupon)}
          title={tCommon("manage")}
        >
          <Settings size={15} />
        </RowActionButton>
      </div>
    </div>
  );
}

export default AdminCouponItemRow;
