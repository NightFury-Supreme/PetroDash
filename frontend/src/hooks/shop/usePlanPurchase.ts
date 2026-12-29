"use client";

import { useState, useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/routing";
import { fetchWithRetry } from "@/utils/fetchWithRetry";
import { createApiUrl } from "@/utils/api/createApiUrl";
import { extractApiErrorCode } from "@/utils/api/parseApiError";
import { getSafeHttpUrl } from "@/utils/safeUrl";
import { useToast } from "@/components/ui/ToastProvider";
import { fetchCurrentUser, updateCachedUser } from "@/utils/userCache";
import { usePaymentGateways, type PaymentGatewayId } from "@/hooks/usePaymentGateways";
import { runRazorpayPlanCheckout, type RazorpayVerifyResponse } from "./razorpayPlanCheckout";
import { runRazorpaySubscriptionCheckout } from "./razorpaySubscriptionCheckout";
import type { BillingCycle } from "@/utils/planPricing";
import type { ShopPlan } from "./useShop";

export function usePlanPurchase() {
  const t = useTranslations("Shop");
  const tBackend = useTranslations("BackendErrors");
  const router = useRouter();
  const { showError, showSuccess } = useToast();
  const { singleGateway, razorpayKeyId } = usePaymentGateways();

  const [selectedPlan, setSelectedPlan] = useState<ShopPlan | null>(null);
  const [showCouponDrawer, setShowCouponDrawer] = useState(false);
  const [purchaseLoading, setPurchaseLoading] = useState(false);
  const [isPopupProcessing, setIsPopupProcessing] = useState(false);
  const [paymentTransition, setPaymentTransition] = useState<"checkout" | "payment" | "free" | null>(null);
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

  const applyVerifiedUser = (user?: RazorpayVerifyResponse["user"]) => {
    if (user) {
      updateCachedUser({
        ...(typeof user.coins === "number" ? { coins: user.coins } : {}),
        ...(user.resources ? { resources: user.resources } : {}),
        ...(user.baseResources ? { baseResources: user.baseResources } : {}),
      });
      if (typeof user.coins === "number") {
        window.dispatchEvent(new CustomEvent("coins:update", { detail: { coins: user.coins } }));
      }
      if (user.resources) {
        window.dispatchEvent(new CustomEvent("resources:update", { detail: { resources: user.resources, baseResources: user.baseResources } }));
      }
      window.dispatchEvent(new Event("user:refresh"));
    } else {
      void fetchCurrentUser({ force: true }).catch((err) => {
        console.error("Failed to refresh user after payment:", err);
      });
      window.dispatchEvent(new Event("user:refresh"));
    }
  };

  const handlePlanPurchase = async (couponCode: string, isFree = false, gateway?: PaymentGatewayId | null, currency?: string | null, autoRenew = false, selectedCycle?: BillingCycle) => {
    if (!selectedPlan) return;
    setPurchaseLoading(true);
    let createdRazorpayOrderId = "";
    let activeGateway: PaymentGatewayId = gateway || singleGateway || "paypal";
    let authToken = "";

    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
      if (!token) throw new Error(t("notAuthenticated"));
      authToken = token;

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

      const resolvedGateway: PaymentGatewayId = gateway || singleGateway || "paypal";
      activeGateway = resolvedGateway;
      const billingCycle = selectedPlan.lifetime ? "lifetime" : (selectedCycle && selectedCycle !== "lifetime" ? selectedCycle : "monthly");
      if (autoRenew && !isFree && !selectedPlan.lifetime) {
        if (resolvedGateway === "razorpay") {
          await runRazorpaySubscriptionCheckout({
            token,
            planId: selectedPlan.id,
            planName: selectedPlan.name,
            billingCycle,
            couponCode,
            currency,
            fallbackKeyId: razorpayKeyId,
            translateError: (code, fallbackKey) => (tBackend.has(code) ? tBackend(code) : t(fallbackKey)),
            onPaymentFailed: (msg) => showError(tBackend.has(msg) ? tBackend(msg) : msg),
            onCheckoutOpened: () => {
              router.prefetch("/plan/success");
              flushSync(() => { setPaymentTransition("checkout"); });
            },
            onCheckoutCompleted: () => {
              flushSync(() => { setPaymentTransition("payment"); });
            },
            onConfirmed: (providerSubId, paymentId) => {
              flushSync(() => { setPaymentTransition("payment"); });
              applyVerifiedUser(undefined);
              const p = paymentId ? `&paymentId=${encodeURIComponent(paymentId)}` : "";
              router.push(`/plan/success?subscriptionId=${encodeURIComponent(providerSubId)}&gateway=razorpay${p}`);
            },
          });
          return;
        }
        const subRes = await fetchWithRetry(createApiUrl("/api/subscriptions").toString(), {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            planId: selectedPlan.id,
            billingCycle,
            provider: "paypal",
            couponCode: couponCode.trim() || undefined,
            currency: currency || undefined,
          }),
        });
        const subData = (await subRes.json().catch(() => ({}))) as { approvalUrl?: string; error?: unknown };
        if (!subRes.ok) {
          const code = extractApiErrorCode(subData, "ERR_PAYPAL_ORDER_CREATION");
          throw new Error(tBackend.has(code) ? tBackend(code) : t("paypalOrderFailed"));
        }
        const safeHref = getSafeHttpUrl(subData.approvalUrl || "", false);
        if (!safeHref) throw new Error(t("paypalOrderFailed"));
        window.location.assign(safeHref);
        return;
      }
      if (resolvedGateway === "razorpay") {
        await runRazorpayPlanCheckout({
          token,
          planId: selectedPlan.id,
          planName: selectedPlan.name,
          billingCycle,
          couponCode,
          currency,
          isFree,
          fallbackKeyId: razorpayKeyId,
          translateError: (code, fallbackKey) => (tBackend.has(code) ? tBackend(code) : t(fallbackKey)),
          onPaymentFailed: (msg) => showError(tBackend.has(msg) ? tBackend(msg) : msg),
          onOrderCreated: (orderId) => { createdRazorpayOrderId = orderId; },
          onCheckoutOpened: () => {
            router.prefetch("/plan/success");
            flushSync(() => { setPaymentTransition("checkout"); });
          },
          onCheckoutCompleted: () => {
            flushSync(() => { setPaymentTransition("payment"); });
          },
          onBypass: (orderId, paymentId) => {
            flushSync(() => { setPaymentTransition("free"); });
            const p = paymentId ? `&paymentId=${encodeURIComponent(paymentId)}` : "";
            router.push("/plan/success?orderId=" + encodeURIComponent(orderId) + p);
          },
          onVerified: (orderId, user, paymentId) => {
            flushSync(() => { setPaymentTransition("payment"); });
            applyVerifiedUser(user);
            const p = paymentId ? `&paymentId=${encodeURIComponent(paymentId)}` : "";
            router.push("/plan/success?orderId=" + encodeURIComponent(orderId) + "&gateway=razorpay" + p);
          },
        });
        return;
      }

      const res = await fetchWithRetry(createApiUrl("/api/paypal/create-order").toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          planId: selectedPlan.id,
          billingCycle,
          couponCode: couponCode.trim() || undefined,
          currency: currency || undefined,
        }),
      });

      const data = (await res.json().catch((err) => {
        console.error("Failed to parse PayPal plan order response:", err);
        return {};
      })) as {
        id?: string;
        paymentId?: string;
        bypassPaypal?: boolean;
        links?: Array<{ rel: string; href: string }>;
        error?: unknown;
      };
      if (!res.ok) {
        const code = extractApiErrorCode(data, isFree ? "ERR_ORDER_FAILED" : "ERR_PAYPAL_ORDER_CREATION");
        throw new Error(tBackend.has(code) ? tBackend(code) : (isFree ? t("orderFailed") : t("paypalOrderFailed")));
      }

      if (data.bypassPaypal) {
        flushSync(() => { setPaymentTransition("free"); });
        const p = data.paymentId ? `&paymentId=${encodeURIComponent(data.paymentId)}` : "";
        router.push("/plan/success?orderId=" + encodeURIComponent(data.id || "") + p);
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
      flushSync(() => { setPaymentTransition(null); });
      const raw = e instanceof Error ? e.message : "";
      if (raw === "ERR_RAZORPAY_DISMISSED") {
        if (createdRazorpayOrderId && authToken) {
          void fetchWithRetry(createApiUrl("/api/razorpay/cancel-order").toString(), {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
            body: JSON.stringify({ orderId: createdRazorpayOrderId }),
          }).catch((cancelErr) => {
            console.warn("Failed to cancel dismissed Razorpay order:", cancelErr);
          });
        }
        return;
      }
      const fallback = isFree ? t("orderFailed") : (activeGateway === "razorpay" ? t("razorpayOrderFailed") : t("paypalOrderFailed"));
      const msg = raw ? (tBackend.has(raw) ? tBackend(raw) : raw) : fallback;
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
    paymentTransition,
    handlePlanPurchase,
    openPlanDrawer,
    closePlanDrawer,
  };
}
