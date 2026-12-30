"use client";

import { Suspense, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { ShoppingCart, CreditCard, ShoppingBag, RefreshCw } from "lucide-react";
import { useSearchParams, useRouter } from "@/i18n/routing";
import { ErrorState, DashboardButton, ErrorDescription } from "@/components/ui/ErrorState";
import { ShopSkeleton } from "@/components/skeletons/shop";
import {
  useShop,
  useShopPurchase,
  usePlanPurchase,
  StoreHeader,
  ShopItemsView,
  PlansView,
  PurchaseDrawer,
  CouponDrawer,
  PaymentVerifyingState,
} from "@/components/shop";
import { CreditTopUpView } from "@/components/shop/CreditTopUpView";
import { useBillingConfig, useBillingSummary, useCachedBillingMode, useCreditTopUp } from "@/hooks/billing";
import { useTabQueryParam } from "@/hooks/useTabQueryParam";
import { useToast } from "@/components/ui/ToastProvider";

const SHOP_TABS = ["items", "plans"] as const;
type ShopTab = (typeof SHOP_TABS)[number];

function StorePageContent() {
  const t = useTranslations("Shop");
  const tCommon = useTranslations("Common");
  const { showError } = useToast();
  const searchParams = useSearchParams();
  const router = useRouter();
  const capturedRef = useRef<string | null>(null);
  const { config: billingConfig, isHourly, loaded: billingLoaded, error: billingError, reload: reloadBilling } = useBillingConfig();
  const cachedBillingMode = useCachedBillingMode();
  const effectiveMode = billingLoaded ? billingConfig.mode : cachedBillingMode;
  const requestedTab = searchParams?.get("tab") === "plans" ? "plans" : "items";
  const { summary: billingSummary, transactions: billingTransactions, refresh: refreshBilling } = useBillingSummary(billingLoaded && isHourly);
  const { submitting: topUpSubmitting, validateCoupon, startTopUp, captureOrder } = useCreditTopUp();

  useEffect(() => {
    const orderId = searchParams?.get("token");
    const hasToken = typeof window !== "undefined" && Boolean(localStorage.getItem("auth_token"));
    if (billingLoaded && isHourly && hasToken && searchParams?.get("paypal") === "success" && orderId && capturedRef.current !== orderId) {
      capturedRef.current = orderId;
      void captureOrder(orderId).finally(() => {
        router.replace("/shop");
      });
    }
  }, [billingLoaded, isHourly, searchParams, captureOrder, router]);

  const [activeTab, setActiveTab] = useTabQueryParam<ShopTab>(SHOP_TABS, "items");
  const classicEnabled = billingLoaded && !isHourly && !billingError;
  const {
    items, plans, error,
    itemsError, plansError,
    coins, activePlans,
    bootstrapDone, currency,
    reload: reloadShop,
  } = useShop(classicEnabled);

  const {
    purchaseItem, setPurchaseItem,
    drawerQty, setDrawerQty,
    buyItem, openDrawer, maxQty, buying,
  } = useShopPurchase();

  const {
    selectedPlan, setSelectedPlan,
    showCouponDrawer, setShowCouponDrawer,
    purchaseLoading, isPopupProcessing, paymentTransition,
    handlePlanPurchase,
  } = usePlanPurchase();

  useEffect(() => {
    if (classicEnabled && error) showError(error);
  }, [classicEnabled, error, showError]);

  if (!billingLoaded && !billingError) return <ShopSkeleton mode={effectiveMode} tab={requestedTab} />;

  if (billingError && !billingLoaded) {
    return (
      <div className="flex flex-col bg-background min-h-screen">
        <ErrorState
          icon={<ShoppingBag strokeWidth={1.5} className="w-[64px] h-[64px] sm:w-[80px] sm:h-[80px]" />}
          kicker={t("loadError")}
          title={t("failedToLoadShop")}
          errorString={billingError}
          description={<ErrorDescription error={billingError} topic="Shop" />}
          buttons={
            <>
              <button
                onClick={() => void reloadBilling(true)}
                className="flex items-center gap-2 bg-[#FF5722] text-white hover:bg-[#ff6939] px-4 py-2 rounded-md text-[13px] font-medium transition-colors"
              >
                <RefreshCw className="w-[14px] h-[14px]" />
                {tCommon("retry")}
              </button>
              <DashboardButton variant="secondary" />
            </>
          }
        />
      </div>
    );
  }

  if (isHourly) {
    return (
      <div className="p-4 sm:p-6 bg-background min-h-screen text-foreground font-sans">
        <div className="flex flex-col h-full space-y-6">
          <CreditTopUpView
            billingConfig={billingConfig}
            summary={billingSummary}
            transactions={billingTransactions}
            submitting={topUpSubmitting}
            onValidateCoupon={validateCoupon}
            onSubmitTopUp={(amt, code, gw, curr) => void startTopUp(amt, code, gw, curr).then(() => refreshBilling())}
          />
        </div>
      </div>
    );
  }

  if (!bootstrapDone) return <ShopSkeleton mode="classic" tab={activeTab} />;

  if (error && items.length === 0 && plans.length === 0) {
    return (
      <div className="flex flex-col bg-background min-h-screen">
        <ErrorState
          icon={<ShoppingBag strokeWidth={1.5} className="w-[64px] h-[64px] sm:w-[80px] sm:h-[80px]" />}
          kicker={t("loadError")}
          title={t("failedToLoadShop")}
          errorString={error}
          description={<ErrorDescription error={error} topic="Shop" />}
          buttons={
            <>
              <button
                onClick={() => void reloadShop()}
                className="flex items-center gap-2 bg-[#FF5722] text-white hover:bg-[#ff6939] px-4 py-2 rounded-md text-[13px] font-medium transition-colors"
              >
                <RefreshCw className="w-[14px] h-[14px]" />
                {tCommon("retry")}
              </button>
              <DashboardButton variant="secondary" />
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen text-foreground font-sans">
      <div className="flex flex-col h-full space-y-6">
        <StoreHeader />

        <div className="flex flex-col lg:flex-row gap-4 lg:gap-8 items-start">
          <aside className="w-full lg:w-48 shrink-0 pt-1">
            <div className="mb-2 lg:mb-4">
              <p className="text-[11px] font-medium uppercase tracking-widest text-fg-faint">
                {t("storeTitle")}
              </p>
            </div>
            <nav className="flex flex-row overflow-x-auto gap-1 pb-2 scrollbar-none lg:flex-col lg:gap-0 lg:space-y-1 lg:overflow-visible lg:pb-0">
              <StoreNavItem active={activeTab === "items"} onClick={() => setActiveTab("items")} icon={ShoppingCart}>
                {t("shopItems")}
              </StoreNavItem>
              <StoreNavItem active={activeTab === "plans"} onClick={() => setActiveTab("plans")} icon={CreditCard}>
                {t("plans")}
              </StoreNavItem>
            </nav>
            <div className="hidden lg:block mt-8 border-t border-line-card pt-6">
              <p className="text-xs text-fg-subtle">{t("purchaseHelpText")}</p>
            </div>
          </aside>
          <div className="flex-1 min-w-0 w-full">
            <div className={activeTab === "items" ? "block" : "hidden"}>
              {itemsError && items.length === 0 ? (
                <ErrorState
                  icon={<ShoppingBag strokeWidth={1.5} className="w-[48px] h-[48px]" />}
                  kicker={t("loadError")}
                  title={t("failedToLoadShop")}
                  errorString={itemsError}
                  description={<ErrorDescription error={itemsError} topic="Shop" />}
                  buttons={
                    <button
                      onClick={() => void reloadShop()}
                      className="flex items-center gap-2 bg-[#FF5722] text-white hover:bg-[#ff6939] px-4 py-2 rounded-md text-[13px] font-medium transition-colors"
                    >
                      <RefreshCw className="w-[14px] h-[14px]" />
                      {tCommon("retry")}
                    </button>
                  }
                />
              ) : (
                <ShopItemsView items={items} buying={buying && purchaseItem ? purchaseItem.key : null} onBuy={openDrawer} />
              )}
            </div>
            <div className={activeTab === "plans" ? "block" : "hidden"}>
              {plansError && plans.length === 0 ? (
                <ErrorState
                  icon={<CreditCard strokeWidth={1.5} className="w-[48px] h-[48px]" />}
                  kicker={t("loadError")}
                  title={t("failedToLoadShop")}
                  errorString={plansError}
                  description={<ErrorDescription error={plansError} topic="Shop" />}
                  buttons={
                    <button
                      onClick={() => void reloadShop()}
                      className="flex items-center gap-2 bg-[#FF5722] text-white hover:bg-[#ff6939] px-4 py-2 rounded-md text-[13px] font-medium transition-colors"
                    >
                      <RefreshCw className="w-[14px] h-[14px]" />
                      {tCommon("retry")}
                    </button>
                  }
                />
              ) : (
                <PlansView plans={plans} activePlans={activePlans} currency={currency} showPricing={billingConfig.plans.showPlanPricing} subscriptionsEnabled={Boolean(billingConfig.plans.subscriptionsEnabled)} onPurchasePlan={(plan) => { setSelectedPlan(plan); setShowCouponDrawer(true); }} />
              )}
            </div>
          </div>
        </div>
      </div>

      <PurchaseDrawer
        item={purchaseItem}
        quantity={drawerQty}
        total={purchaseItem ? Number(purchaseItem.pricePerUnit ?? purchaseItem.price ?? 0) * drawerQty : 0}
        coins={coins}
        buying={buying}
        onClose={() => setPurchaseItem(null)}
        onDecrease={() => setDrawerQty((q) => Math.max(1, q - 1))}
        onIncrease={() => setDrawerQty((q) => Math.min(maxQty, q + 1))}
        onQuantityChange={(v) => setDrawerQty(Math.max(1, Math.min(maxQty, Math.floor(v))))}
        onConfirm={buyItem}
      />

      <CouponDrawer
        isOpen={showCouponDrawer}
        onClose={() => { setShowCouponDrawer(false); setSelectedPlan(null); }}
        onConfirm={handlePlanPurchase}
        plan={selectedPlan}
        loading={purchaseLoading}
        isPopupProcessing={isPopupProcessing}
        subscriptionsEnabled={Boolean(billingConfig.plans.subscriptionsEnabled)}
      />

      {paymentTransition && <PaymentVerifyingState mode={paymentTransition} overlay />}
    </div>
  );
}

export default function StorePage() {
  return (
    <Suspense fallback={<ShopSkeleton mode={null} />}>
      <StorePageContent />
    </Suspense>
  );
}

function StoreNavItem({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon?: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`
        group relative flex shrink-0 whitespace-nowrap lg:w-full lg:shrink items-center gap-2.5 lg:gap-3 rounded-lg px-2.5 py-2 text-start text-sm font-medium transition-colors
        focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/30
        ${active ? "bg-foreground/10 text-foreground" : "text-fg-dim hover:bg-foreground/5 hover:text-fg-body"}
      `}
    >
      {Icon && <Icon size={17} strokeWidth={1.75} className="shrink-0" />}
      <span className="truncate">{children}</span>
    </button>
  );
}
