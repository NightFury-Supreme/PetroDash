"use client";

import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { ErrorState } from "@/components/ui/ErrorState";

export type PaymentTransitionMode = "checkout" | "payment" | "free";

interface PaymentVerifyingStateProps {
  mode?: PaymentTransitionMode;
  overlay?: boolean;
}

function BouncingDots() {
  return (
    <div className="flex items-center justify-center gap-3 h-[64px] sm:h-[80px]">
      <span className="w-3 h-3 rounded-full bg-[#FF5722] animate-bounce [animation-delay:-0.3s]" />
      <span className="w-3 h-3 rounded-full bg-[#FF5722] animate-bounce [animation-delay:-0.15s]" />
      <span className="w-3 h-3 rounded-full bg-[#FF5722] animate-bounce" />
    </div>
  );
}

export function PaymentVerifyingState({ mode = "payment", overlay = false }: PaymentVerifyingStateProps) {
  const t = useTranslations("Shop");

  const content = mode === "checkout" ? (
    <div className="min-h-[100dvh] w-full bg-background flex items-center justify-center">
      <BouncingDots />
    </div>
  ) : (
    <ErrorState
      fullScreen
      icon={<BouncingDots />}
      title={mode === "free" ? t("settingUpPlan") : t("confirmingPayment")}
      description={<p className="m-0">{mode === "free" ? t("settingUpPlanDesc") : t("confirmingPaymentDesc")}</p>}
    />
  );

  if (!overlay) return content;
  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-background overflow-y-auto">
      {content}
    </div>,
    document.body
  );
}
