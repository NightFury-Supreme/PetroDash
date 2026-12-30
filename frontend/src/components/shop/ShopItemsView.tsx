"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Coins, ShoppingBag } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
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
  const format = useFormatter();

  const formatUnit = (unit?: string) => {
    if (!unit || unit === "count") return "";
    return unit;
  };

  return (
    <section className="mt-2 lg:mt-8">
      <div className="mb-3">
        <h2 className="text-lg font-semibold text-foreground">{t("resources")}</h2>
        <p className="mt-0.5 text-xs text-fg-subtle">{t("purchaseHelpText")}</p>
      </div>

      {items.length === 0 ? (
        <EmptyState icon={ShoppingBag} title={t("noItems")} />
      ) : (
        <div className="w-full">
          <div className="hidden gap-4 grid-cols-[2fr_1fr_1fr_92px] border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/20 md:grid">
            <span>{tCommon("resource")}</span>
            <span>{t("included")}</span>
            <span>{t("price")}</span>
            <span className="text-end">{tCommon("action")}</span>
          </div>

          <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
            {items.map((item) => {
              const Icon = getShopIcon(item.key || item.name);
              const unit = formatUnit(item.unit);
              const amount = format.number(Number(item.amountPerUnit ?? item.amount ?? 0));
              const price = format.number(Number(item.pricePerUnit ?? item.price ?? 0));

              return (
                <div
                  key={item.id || item.key}
                  className="flex flex-col gap-3 px-4 py-4 sm:px-5 transition hover:bg-foreground/[0.015] md:grid md:grid-cols-[2fr_1fr_1fr_92px] md:gap-4 md:items-center"
                >
                  <div className="flex items-start justify-between gap-3 md:contents">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center text-fg-dim md:h-10 md:w-10">
                        <Icon className="h-[18px] w-[18px] md:h-5 md:w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">
                          {getLocalizedItemName(item.key, item.name, t)}
                        </p>
                        <p className="text-xs text-fg-subtle truncate">
                          {getLocalizedItemDescription(item.key, item.name, t)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1 pt-0.5 md:hidden tabular-nums">
                      <Coins className="h-3.5 w-3.5 text-fg-dim shrink-0" strokeWidth={1.5} />
                      <span className="text-sm font-semibold text-foreground">{price}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 md:contents">
                    <div className="flex items-baseline gap-1.5 tabular-nums ps-12 md:ps-0">
                      <span className="text-sm font-medium text-fg-body md:text-lg md:font-normal">+{amount}</span>
                      {unit && (
                        <span className="text-[11px] text-fg-dim uppercase tracking-wide">{unit}</span>
                      )}
                    </div>

                    <div className="hidden md:flex items-center gap-1.5 tabular-nums">
                      <Coins className="h-3.5 w-3.5 text-foreground" strokeWidth={1.5} />
                      <span className="text-lg font-normal text-foreground/80">{price}</span>
                    </div>

                    <div className="flex justify-end shrink-0">
                      <button
                        type="button"
                        disabled={buying === item.key || item.enabled === false}
                        onClick={() => onBuy(item)}
                        className="h-8 rounded-md bg-[#FF5722]/10 px-4 text-xs font-semibold text-[#FF5722] transition-colors hover:bg-[#FF5722]/20 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                      >
                        {buying === item.key ? "..." : t("purchase")}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-col gap-1 px-1 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-fg-faint">{t("resourcesAddedInstantly")}</p>
        <p className="text-xs text-fg-faint">{t("maxUnitsPerPurchase", { max: MAX_QUANTITY })}</p>
      </div>
    </section>
  );
}
