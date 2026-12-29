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
    <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#FF5722]">{t("title")}</h1>
        <p className="mt-1 text-sm text-fg-dim">{t("subtitle")}</p>
      </div>
      {typeof coins === "number" && (
        <div className="flex items-center gap-2 border-b sm:border-b-0 sm:border-s border-foreground/[0.08] pb-2 sm:pb-0 sm:ps-5 shrink-0">
          <Coins size={16} className="text-[#FF5722]" />
          <div className="flex flex-col">
            <span className="text-[9px] uppercase tracking-[0.13em] text-fg-faint leading-none">
              {t("balance")}
            </span>
            <span className="text-base font-semibold text-foreground tabular-nums leading-tight mt-0.5">
              {format.number(coins)} {t("coinsUnit")}
            </span>
          </div>
        </div>
      )}
    </header>
  );
}
