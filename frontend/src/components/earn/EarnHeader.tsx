"use client";

import React from "react";
import { Coins } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

export interface EarnHeaderProps {
  coins?: number;
}

export function EarnHeader({ coins }: EarnHeaderProps) {
  const t = useTranslations("Earn");
  const format = useFormatter();

  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-[#FF5722]">{t("title")}</h1>
        <p className="mt-1 text-sm text-fg-dim">{t("subtitle")}</p>
      </div>
      {typeof coins === "number" && (
        <div className="flex items-center justify-between gap-3 border-y border-foreground/[0.06] py-3 sm:shrink-0 sm:justify-start sm:gap-2.5 sm:border-y-0 sm:border-s sm:border-foreground/[0.08] sm:py-0 sm:ps-5">
          <div className="flex items-center gap-2 sm:hidden">
            <Coins size={15} className="shrink-0 text-[#FF5722]" />
            <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-fg-faint">
              {t("balance")}
            </span>
          </div>
          <Coins size={16} className="hidden shrink-0 text-[#FF5722] sm:block" />
          <div className="flex flex-col items-end sm:items-start">
            <span className="hidden text-[9px] uppercase tracking-[0.13em] leading-none text-fg-faint sm:block">
              {t("balance")}
            </span>
            <span className="text-sm font-semibold leading-tight text-foreground tabular-nums sm:mt-0.5 sm:text-base">
              {format.number(coins)} <span className="text-xs font-normal text-fg-dim sm:text-sm sm:font-semibold sm:text-foreground">{t("coinsUnit")}</span>
            </span>
          </div>
        </div>
      )}
    </header>
  );
}
