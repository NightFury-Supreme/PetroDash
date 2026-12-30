"use client";

import React from "react";
import { useFormatter, useTranslations } from "next-intl";

interface ReferralHeaderProps {
  readonly referrerCoins: number;
}

export function ReferralHeader({ referrerCoins }: ReferralHeaderProps) {
  const t = useTranslations("Referrals");
  const format = useFormatter();

  return (
    <header>
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-[#FF5722]">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-fg-dim">
          {t("subtitle", { coins: format.number(referrerCoins) })}
        </p>
      </div>
    </header>
  );
}
