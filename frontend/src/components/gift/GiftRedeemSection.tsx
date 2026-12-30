"use client";

import { Gift, Ticket } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRedeemGift } from "./hooks/useRedeemGift";
import { LegalAgreementNotice } from "@/components/legal";

export function GiftRedeemSection() {
  const t = useTranslations("Gift");
  const { redeemCode, submitting, setRedeemCode, handleRedeem } = useRedeemGift();

  return (
    <section aria-label={t("redeemTitle")} className="border-y border-foreground/[0.06] divide-y divide-foreground/[0.06] md:divide-y-0 md:grid md:grid-cols-2">
      <div className="flex flex-col px-4 py-5 sm:p-6 md:border-e md:border-foreground/[0.06]">
        <div className="flex items-start gap-3 mb-4">
          <div className="flex items-center justify-center pt-1 shrink-0" aria-hidden="true">
            <Gift className="h-4 w-4 text-fg-dim" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight text-foreground">{t("redeemTitle")}</h2>
            <p className="mt-0.5 text-xs text-fg-dim">{t("redeemSubtitle")}</p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:gap-2">
          <div className="relative flex-1 min-w-0">
            <Ticket className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-faint" aria-hidden="true" />
            <input
              value={redeemCode}
              onChange={(e) => setRedeemCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => { if (e.key === "Enter") handleRedeem(); }}
              placeholder={t("redeemInputPlaceholder")}
              aria-label={t("redeemTitle")}
              className="h-10 w-full rounded-lg border border-foreground/[0.06] bg-surface-3 ps-9 pe-3 text-sm font-medium tracking-widest text-fg-secondary outline-none placeholder:text-fg-ghost transition focus:border-[#FF5722]/50 focus-visible:ring-1 focus-visible:ring-[#FF5722]"
            />
          </div>
          <button
            type="button"
            onClick={handleRedeem}
            disabled={!redeemCode.trim() || submitting}
            aria-label={t("redeemButton")}
            className="flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-5 text-xs font-medium transition bg-[#FF5722] text-white hover:bg-[#ff6939] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]/50"
          >
            {submitting ? t("redeemingButton") : t("redeemButton")}
          </button>
        </div>
        <LegalAgreementNotice action="redeemGift" className="mt-3" />
      </div>
      <div className="flex flex-col justify-center px-4 py-5 sm:p-6 bg-foreground/[0.01]">
        <div className="text-[10px] font-medium uppercase tracking-widest text-fg-faint mb-2" aria-hidden="true">
          {t("howItWorksTitle")}
        </div>
        <p className="text-sm text-fg-dim leading-relaxed">
          {t("howItWorksBody")}
        </p>
      </div>
    </section>
  );
}
