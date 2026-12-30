"use client";

import React from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";

interface CouponsHeaderProps {
  onCreateNew: () => void;
}

export function CouponsHeader({ onCreateNew }: CouponsHeaderProps) {
  const t = useTranslations("Admin.coupons");

  return (
    <div className="mb-4 sm:mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-foreground leading-6">{t("title")}</h2>
        <p className="text-xs text-fg-subtle">{t("description")}</p>
      </div>
      <div className="flex items-center self-start sm:self-auto shrink-0">
        <button
          onClick={onCreateNew}
          type="button"
          className="flex h-8 items-center justify-center gap-1.5 px-3 rounded-md text-xs font-medium transition-colors bg-[#FF5722] text-white hover:bg-[#ff6939]"
        >
          <Plus size={13} />
          {t("createCoupon")}
        </button>
      </div>
    </div>
  );
}

export default CouponsHeader;
