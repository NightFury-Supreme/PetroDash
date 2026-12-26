"use client";

import { useState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/routing";
import { fetchWithRetry } from "@/utils/fetchWithRetry";
import { createApiUrl } from "@/utils/api/createApiUrl";
import { extractApiErrorCode } from "@/utils/api/parseApiError";
import { getSafeHttpUrl } from "@/utils/safeUrl";
import { useToast } from "@/components/ui/ToastProvider";
import { fetchCurrentUser } from "@/utils/userCache";
import type { ShopPlan } from "./useShop";

export function usePlanPurchase() {
  const t = useTranslations("Shop");
  const tBackend = useTranslations("BackendErrors");
  const router = useRouter();
  const { showError, showSuccess } = useToast();

  const [selectedPlan, setSelectedPlan] = useState<ShopPlan | null>(null);
  const [showCouponDrawer, setShowCouponDrawer] = useState(false);
  const [purchaseLoading, setPurchaseLoading] = useState(false);
  const [isPopupProcessing, setIsPopupProcessing] = useState(false);
  const checkClosedRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (typeof window !== "undefined" && event.origin !== window.location.origin) return;
      if (event.data?.type === "PAYPAL_SUCCESS") {
        if (checkClosedRef.current) {
          clearInterval(checkClosedRef.current);
          checkClosedRef.current = null;
        }
        setIsPopupProcessing(false);
        showSuccess(t("paymentSuccess"));
        setShowCouponDrawer(false);
        setSelectedPlan(null);
        void fetchCurrentUser({ force: true })
          .then((u) => {
            if (u) {
              window.dispatchEvent(new CustomEvent("coins:update", { detail: { coins: u.coins } }));
              window.dispatchEvent(new CustomEvent("resources:update", { detail: { resources: u.resources } }));
              window.dispatchEvent(new Event("user:refresh"));
            }
          })
          .catch((err) => {
            console.error("Failed to refresh user after PayPal success:", err);
          });
      }
    };

    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
      if (checkClosedRef.current) {
        clearInterval(checkClosedRef.current);
        checkClosedRef.current = null;
      }
    };
  }, [showSuccess, t]);

  const handlePlanPurchase = async (couponCode: string, isFree = false) => {
    if (!selectedPlan) return;
    setPurchaseLoading(true);

    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
      if (!token) throw new Error(t("notAuthenticated"));

      if (selectedPlan.redirectionLink) {
        const safeRedirect = getSafeHttpUrl(selectedPlan.redirectionLink, true);
        if (!safeRedirect) {
          throw new Error(t("orderFailed"));
        }
        if (safeRedirect.startsWith("/")) {
          router.push(safeRedirect);
        } else {
          window.location.assign(safeRedirect);
        }
        setShowCouponDrawer(false);
        setSelectedPlan(null);
        return;
      }

      const billingCycle = selectedPlan.lifetime ? "lifetime" : "monthly";
      const res = await fetchWithRetry(createApiUrl("/api/paypal/create-order").toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          planId: selectedPlan.id,
          billingCycle,
          couponCode: couponCode.trim() || undefined,
        }),
      });

      const data = (await res.json().catch((err) => {
        console.error("Failed to parse PayPal plan order response:", err);
        return {};
      })) as {
        id?: string;
        bypassPaypal?: boolean;
        links?: Array<{ rel: string; href: string }>;
        error?: unknown;
      };
      if (!res.ok) {
        const code = extractApiErrorCode(data, isFree ? "ERR_ORDER_FAILED" : "ERR_PAYPAL_ORDER_CREATION");
        throw new Error(tBackend.has(code) ? tBackend(code) : (isFree ? t("orderFailed") : t("paypalOrderFailed")));
      }

      if (data.bypassPaypal) {
        router.push("/plan/success?orderId=" + encodeURIComponent(data.id || ""));
        setShowCouponDrawer(false);
        setSelectedPlan(null);
        return;
      }

      if (data.links && data.links.length > 0) {
        const link = data.links.find((l) => l.rel === "approve");
        if (link) {
          const safeHref = getSafeHttpUrl(link.href, false);
          if (!safeHref) {
            throw new Error(t("paypalOrderFailed"));
          }
          window.location.assign(safeHref);
          return;
        }
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : (isFree ? t("orderFailed") : t("paypalOrderFailed"));
      showError(msg);
    } finally {
      setPurchaseLoading(false);
    }
  };

  const openPlanDrawer = (plan: ShopPlan) => {
    setSelectedPlan(plan);
    setShowCouponDrawer(true);
  };

  const closePlanDrawer = () => {
    setShowCouponDrawer(false);
    setSelectedPlan(null);
  };

  return {
    selectedPlan,
    setSelectedPlan,
    showCouponDrawer,
    setShowCouponDrawer,
    purchaseLoading,
    isPopupProcessing,
    handlePlanPurchase,
    openPlanDrawer,
    closePlanDrawer,
  };
}
