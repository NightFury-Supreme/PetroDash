"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { fetchWithRetry } from "@/utils/fetchWithRetry";
import { createApiUrl } from "@/utils/api/createApiUrl";
import { extractApiErrorCode } from "@/utils/api/parseApiError";
import { useToast } from "@/components/ui/ToastProvider";
import { getLocalizedItemName } from "@/components/shop/shopUtils";
import { updateCachedUser, type UserResourceLimits } from "@/utils/userCache";
import type { ShopItem } from "./useShop";

export function useShopPurchase() {
  const t = useTranslations("Shop");
  const tError = useTranslations("BackendErrors");
  const { showError, showSuccess } = useToast();
  const [purchaseItem, setPurchaseItem] = useState<ShopItem | null>(null);
  const [drawerQty, setDrawerQty] = useState(1);
  const [buying, setBuying] = useState<string | null>(null);

  const buyItem = async (): Promise<boolean> => {
    if (!purchaseItem) return false;
    const key = purchaseItem.key;
    const quantity = drawerQty;

    setBuying(key);

    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
      const r = await fetchWithRetry(createApiUrl("/api/shop/purchase").toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ itemKey: key, quantity }),
      });
      const d = (await r.json().catch((err) => {
        console.error("Failed to parse shop purchase response:", err);
        return {};
      })) as {
        ok?: boolean;
        coins?: number;
        resources?: UserResourceLimits;
        baseResources?: Record<string, number>;
        error?: { code?: string; message?: string } | string;
      };
      if (!r.ok) {
        throw new Error(extractApiErrorCode(d, "ERR_INTERNAL_SERVER"));
      }

      if (typeof d.coins === "number" || d.resources) {
        updateCachedUser({
          ...(typeof d.coins === "number" ? { coins: d.coins } : {}),
          ...(d.resources ? { resources: d.resources } : {}),
          ...(d.baseResources ? { baseResources: d.baseResources } : {}),
        });
        if (typeof d.coins === "number") {
          window.dispatchEvent(new CustomEvent("coins:update", { detail: { coins: d.coins } }));
        }
        if (d.resources) {
          window.dispatchEvent(new CustomEvent("resources:update", { detail: { resources: d.resources, baseResources: d.baseResources } }));
        }
        window.dispatchEvent(new Event("user:refresh"));
      }

      showSuccess(
        t("purchaseSuccess", {
          quantity,
          name: getLocalizedItemName(purchaseItem.key, purchaseItem.name, t),
        })
      );
      return true;
    } catch (e: unknown) {
      const code = e instanceof Error ? e.message : "ERR_INTERNAL_SERVER";
      const msg = tError.has(code) ? tError(code) : t("purchaseFailed");
      showError(msg);
      return false;
    } finally {
      setBuying(null);
    }
  };

  const openDrawer = (item: ShopItem) => {
    setPurchaseItem(item);
    setDrawerQty(1);
  };

  const maxQty = purchaseItem ? Number(purchaseItem.maxPerPurchase || 99) : 99;

  return {
    purchaseItem,
    setPurchaseItem,
    drawerQty,
    setDrawerQty,
    buyItem,
    openDrawer,
    maxQty,
    buying: buying === purchaseItem?.key,
  };
}
