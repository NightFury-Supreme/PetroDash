"use client";

import { useTranslations } from "next-intl";
import { Coins, ShoppingBag } from "lucide-react";
import type { ShopItem } from "@/hooks/shop";
import { getShopIcon, MAX_QUANTITY, getLocalizedItemName, getLocalizedItemDescription } from "./shopUtils";

interface ShopItemsViewProps {
  items: ShopItem[];
  buying: string | null;
  onBuy: (item: ShopItem) => void;
}

export function ShopItemsView({ items, buying, onBuy }: ShopItemsViewProps) {
  const t = useTranslations("Shop");
  const tCommon = useTranslations("Common");

  const formatUnit = (unit?: string) => {
    if (!unit || unit === "count") return "";
    return unit;
  };

  return (
    <section className="mt-8">
      <div className="mb-3">
        <h2 className="text-lg font-semibold text-foreground">{t("resources")}</h2>
        <p className="mt-0.5 text-xs text-fg-subtle">{t("purchaseHelpText")}</p>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <ShoppingBag className="mb-3 h-8 w-8 text-foreground/20" />
          <p className="text-sm text-foreground/40">{t("noItems")}</p>
        </div>
      ) : (
        <div className="w-full">
          <div className="hidden gap-4 grid-cols-[2fr_1fr_1fr_80px] border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/20 md:grid">
            <span>{tCommon("resource")}</span>
            <span>{t("included")}</span>
            <span>{t("price")}</span>
            <span className="text-right">{tCommon("action")}</span>
          </div>

          <div className="divide-y divide-foreground/[0.06]">
            {items.map((item) => {
              const Icon = getShopIcon(item.key || item.name);

              return (
                <div
                  key={item.id || item.key}
                  className="flex flex-col gap-4 px-5 py-4 transition hover:bg-foreground/[0.015] md:grid md:grid-cols-[2fr_1fr_1fr_80px] md:items-center"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center text-foreground/50">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground/80 truncate">
                        {getLocalizedItemName(item.key, item.name, t)}
                      </p>
                      <p className="text-xs text-foreground/30 truncate">
                        {getLocalizedItemDescription(item.key, item.name, t)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-lg font-normal text-foreground/80">+{item.amountPerUnit ?? item.amount ?? 0}</span>
                    {formatUnit(item.unit) && (
                      <span className="text-xs text-foreground/30 uppercase tracking-wide">{formatUnit(item.unit)}</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Coins className="h-3.5 w-3.5 text-foreground" strokeWidth={1.5} />
                    <span className="text-lg font-normal text-foreground/80">{item.pricePerUnit ?? item.price ?? 0}</span>
                  </div>

                  <div className="flex justify-end mt-2 md:mt-0">
                    <button
                      type="button"
                      disabled={buying === item.key || item.enabled === false}
                      onClick={() => onBuy(item)}
                      className="h-8 w-full md:w-auto rounded-md bg-[#FF5722]/10 px-4 text-xs font-semibold text-[#FF5722] transition-all hover:bg-[#FF5722]/20 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {buying === item.key ? "..." : t("purchase")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-4 flex items-center justify-between px-1">
        <p className="text-xs text-fg-faint">{t("resourcesAddedInstantly")}</p>
        <p className="text-xs text-fg-faint">{t("maxUnitsPerPurchase", { max: MAX_QUANTITY })}</p>
      </div>
    </section>
  );
}
