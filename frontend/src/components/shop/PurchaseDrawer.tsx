"use client";

import { useState } from "react";
import { Coins, Minus, Plus, Loader2 } from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { useFormatter, useTranslations } from "next-intl";
import type { ShopItem } from "@/hooks/shop";
import { getCachedUserSync } from "@/utils/userCache";
import { LegalAgreementNotice } from "@/components/legal";
import {
  getTotalAmount,
  MAX_QUANTITY,
  SummaryRow,
  getLocalizedItemName,
  getLocalizedItemDescription,
} from "./shopUtils";

interface PurchaseDrawerProps {
  item: ShopItem | null;
  quantity: number;
  total: number;
  coins?: number | null;
  buying: boolean;
  onClose: () => void;
  onDecrease: () => void;
  onIncrease: () => void;
  onQuantityChange: (v: number) => void;
  onConfirm: () => Promise<boolean>;
}

function CheckoutSectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-[11px] font-medium uppercase tracking-[0.1em] text-fg-dim">
      {children}
    </h2>
  );
}

export function PurchaseDrawer({
  item,
  quantity,
  total,
  coins,
  buying,
  onClose,
  onDecrease,
  onIncrease,
  onQuantityChange,
  onConfirm,
}: PurchaseDrawerProps) {
  const t = useTranslations("Shop");
  const tCommon = useTranslations("Common");
  const format = useFormatter();
  const [lastItem, setLastItem] = useState<ShopItem | null>(null);

  if (item && item !== lastItem) {
    setLastItem(item);
  }

  const displayItem = item || lastItem;
  const maxQty = displayItem ? displayItem.maxPerPurchase || MAX_QUANTITY : MAX_QUANTITY;

  const userCoins = typeof coins === "number" ? coins : (getCachedUserSync()?.coins ?? 0);
  const hasEnoughCoins = userCoins >= total;
  const isPurchaseDisabled = buying || !displayItem || !hasEnoughCoins;

  return (
    <Drawer
      isOpen={!!item}
      onClose={onClose}
      title={t("checkout")}
      subtitle={t("completePurchase")}
      icon={<Coins className="text-fg-secondary" size={22} />}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={async () => {
              if (isPurchaseDisabled) return;
              const success = await onConfirm();
              if (success) {
                onClose();
              }
            }}
            disabled={isPurchaseDisabled}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
              isPurchaseDisabled
                ? "bg-surface-4 text-fg-dim border border-line cursor-not-allowed"
                : "bg-[#FF5722] text-white hover:bg-[#E64D1F] border border-transparent"
            }`}
          >
            {buying ? (
              <>
                <Loader2 size={14} className="animate-spin shrink-0" />
                {t("processing")}
              </>
            ) : (
              <>
                <Coins size={14} className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                {t("purchase")} &middot; {total} {t("coins")}
              </>
            )}
          </button>
        </div>
      }
    >
      {displayItem && (
        <div className="flex flex-col gap-9 pb-0 font-sans">
          <div>
            <section>
              <div className="border-b border-foreground/[0.07]">
                <div className="flex flex-col gap-5 pb-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[14px] font-semibold text-fg-body">
                        {getLocalizedItemName(displayItem.key, displayItem.name, t)}
                      </h2>
                    </div>
                    <p className="mt-1.5 text-[10px] text-fg-subtle">
                      +{displayItem.amountPerUnit ?? displayItem.amount ?? 0} {displayItem.unit} {t("perUnit")}
                    </p>
                  </div>
                  <div className="text-start sm:text-end">
                    <p className="text-[8px] uppercase tracking-[0.1em] text-fg-faint">{t("pricePerUnit")}</p>
                    <p className="mt-1 text-[20px] font-semibold tracking-[-0.03em] text-foreground">
                      {displayItem.pricePerUnit ?? displayItem.price ?? 0}{" "}
                      <span className="text-[12px] text-fg-dim">{t("coins")}</span>
                    </p>
                  </div>
                </div>
              </div>
              <p className="mt-4 text-[11px] leading-5 text-fg-faint">
                {getLocalizedItemDescription(
                  displayItem.key,
                  displayItem.description || displayItem.name,
                  t
                )}
              </p>
            </section>

            <section className="mt-9">
              <div className="mb-4 flex items-center justify-between">
                <CheckoutSectionTitle>{t("quantity")}</CheckoutSectionTitle>
                <span className="text-[10px] text-fg-subtle">
                  {t("maximum")} {maxQty}
                </span>
              </div>
              <div className="flex h-11 overflow-hidden rounded-lg border border-line-subtle bg-surface-4">
                <button
                  type="button"
                  onClick={onDecrease}
                  disabled={quantity <= 1}
                  aria-label={t("decreaseQuantity")}
                  className="flex w-12 items-center justify-center bg-surface-1 text-fg-subtle transition-colors hover:bg-surface-card hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <Minus size={14} />
                </button>
                <input
                  type="number"
                  id="store-quantity"
                  value={quantity}
                  aria-label={t("quantity")}
                  onChange={(e) => onQuantityChange(parseInt(e.target.value) || 1)}
                  className="w-full min-w-0 bg-transparent text-center text-[13px] font-medium text-foreground outline-none"
                  min="1"
                  max={maxQty}
                />
                <button
                  type="button"
                  onClick={onIncrease}
                  disabled={quantity >= maxQty}
                  aria-label={t("increaseQuantity")}
                  className="flex w-12 items-center justify-center bg-surface-1 text-fg-subtle transition-colors hover:bg-surface-card hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <Plus size={14} />
                </button>
              </div>
            </section>
          </div>

          <div className="space-y-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
                {t("orderSummary")}
              </p>
              <div className="mt-4 space-y-3.5">
                <SummaryRow
                  label={t("pricePerUnit")}
                  value={`${displayItem.pricePerUnit ?? displayItem.price ?? 0} ${t("coins")}`}
                />
                <SummaryRow label={t("quantity")} value={`× ${quantity}`} />
                <SummaryRow label={tCommon("resource")} value={getTotalAmount(displayItem, quantity, t("unitsFallback"), (n) => format.number(n))} />
              </div>
            </div>

            <div className={`rounded-lg border p-4 transition-colors ${
              !hasEnoughCoins
                ? "border-red-500/20 bg-red-500/[0.03]"
                : "border-line-subtle bg-surface-4"
            }`}>
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[9px] uppercase tracking-[0.08em] text-fg-faint">{t("total")}</p>
                  <p className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
                    {total}
                  </p>
                </div>
                <div className="text-end">
                  <p className="text-[9px] uppercase tracking-[0.08em] text-fg-faint">{tCommon("balance")}</p>
                  <p className={`mt-0.5 text-xs font-medium ${!hasEnoughCoins ? "text-red-600 dark:text-red-400" : "text-foreground/60"}`}>
                    {userCoins} {t("coins")}
                  </p>
                </div>
              </div>
            </div>
            <LegalAgreementNotice action="purchase" />
          </div>
        </div>
      )}
    </Drawer>
  );
}
