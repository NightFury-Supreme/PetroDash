"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Link2, Copy, Check } from "lucide-react";

interface ReferralLinkCardProps {
  readonly link: string;
  readonly copied: boolean;
  readonly onCopy: () => void;
}

export function ReferralLinkCard({ link, copied, onCopy }: ReferralLinkCardProps) {
  const t = useTranslations("Referrals");
  const tCommon = useTranslations('Common');

  return (
    <section aria-label={t("yourReferralLink")}>
      <div className="mb-3">
        <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-fg-faint">
          {t("yourReferralLink")}
        </p>
        <p className="mt-1 text-xs text-fg-dim">{t("shareWithFriends")}</p>
      </div>

      <div className="flex overflow-hidden rounded-lg border border-foreground/[0.08] bg-surface-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3 px-3 sm:px-4">
          <Link2 size={15} className="shrink-0 text-[#FF5722]" aria-hidden="true" />
          <span dir="ltr" className="truncate text-xs sm:text-sm text-foreground" title={link}>
            {link}
          </span>
        </div>

        <button
          type="button"
          onClick={onCopy}
          aria-label={copied ? t("copied") : tCommon('copy')}
          className="flex h-11 sm:h-12 shrink-0 items-center gap-1.5 sm:gap-2 border-s border-foreground/[0.07] px-3 sm:px-5 text-xs font-medium transition hover:bg-foreground/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]/50 whitespace-nowrap"
        >
          {copied ? (
            <>
              <Check size={14} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span className="text-emerald-600 dark:text-emerald-400">{t("copied")}</span>
            </>
          ) : (
            <>
              <Copy size={14} className="text-fg-dim" aria-hidden="true" />
              <span className="text-fg-secondary">{tCommon('copy')}</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
