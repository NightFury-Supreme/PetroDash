"use client";

import { useTranslations } from "next-intl";

export function StoreHeader() {
  const t = useTranslations("Shop");

  return (
    <header className="flex items-center justify-between">
      <div>
        <h1 className="text-2xl font-bold text-[#FF5722] tracking-tight">{t("storeTitle")}</h1>
        <p className="text-fg-dim mt-1 text-sm">{t("storeSubtitle")}</p>
      </div>
    </header>
  );
}
