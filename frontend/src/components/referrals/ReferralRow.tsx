"use client";

import React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { CheckCircle2, Clock3 } from "lucide-react";
import type { ReferralUser } from "./types";

function maskName(name: string): string {
  return name
    .split(" ")
    .map((part) => {
      if (!part) return "";
      if (part.length === 1) return "*";
      return `${part.charAt(0)}${"*".repeat(Math.min(part.length - 1, 3))}`;
    })
    .join(" ");
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");

  if (!local || !domain) return "***";

  const maskedLocal =
    local.length <= 1
      ? "*"
      : `${local.charAt(0)}${"*".repeat(Math.min(local.length - 1, 4))}`;

  const domainParts = domain.split(".");

  const maskedDomain =
    domainParts.length > 0
      ? `${domainParts[0].charAt(0)}${"*".repeat(
          Math.min(Math.max(domainParts[0].length - 1, 1), 5)
        )}`
      : "***";

  const extension =
    domainParts.length > 1 ? `.${domainParts.slice(1).join(".")}` : "";

  return `${maskedLocal}@${maskedDomain}${extension}`;
}

export function ReferralRow({ user }: { user: ReferralUser }) {
  const t = useTranslations("Referrals");
  const tCommon = useTranslations('Common');
  const format = useFormatter();

  const initials = user.name
    .split(" ")
    .map((part) => part.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const earned = user.statusKey ? user.statusKey === "earned" : user.status === "Earned";
  const maskedName = maskName(user.name);
  const maskedEmail = maskEmail(user.email);
  const parsedJoined = user.joinedAtIso ? new Date(user.joinedAtIso) : null;
  const formattedJoined = parsedJoined && !Number.isNaN(parsedJoined.getTime())
    ? format.dateTime(parsedJoined, { dateStyle: "medium" })
    : user.joinedAt;

  return (
    <div className="group flex flex-col gap-2 px-4 py-4 sm:px-5 transition hover:bg-foreground/[0.015] md:grid md:gap-4 md:grid-cols-[minmax(260px,1fr)_180px_140px] md:items-center md:py-5">
      <div className="flex items-start justify-between gap-3 md:contents">
        <div className="flex min-w-0 items-center gap-3 md:gap-4">
          <div className="flex h-9 w-9 md:h-10 md:w-10 shrink-0 items-center justify-center rounded-full border border-foreground/[0.07] bg-foreground/[0.035] text-[10px] font-semibold text-fg-dim">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground md:text-fg-body">
              {maskedName}
            </p>
            <p className="mt-0.5 truncate text-xs text-fg-dim">{maskedEmail}</p>
          </div>
        </div>

        <div className="shrink-0 pt-0.5 text-end md:hidden">
          {earned ? (
            <div className="flex flex-col items-end gap-0.5">
              <div className="whitespace-nowrap tabular-nums">
                <span className="text-sm font-semibold text-[#FF5722]">
                  +{format.number(user.reward)}
                </span>
                <span className="ms-1 text-[10px] text-fg-faint">{t("coinsUnit")}</span>
              </div>
              <span className="flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 size={11} />
                {t("earned")}
              </span>
            </div>
          ) : (
            <span className="flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
              <Clock3 size={12} />
              {tCommon('pending')}
            </span>
          )}
        </div>
      </div>

      <div className="ps-12 md:ps-0">
        <span className="me-1.5 text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint md:hidden">
          {t("joined")}
        </span>
        <span className="text-xs text-fg-secondary md:text-fg-dim tabular-nums">{formattedJoined}</span>
      </div>

      <div className="hidden md:block md:text-end">
        {earned ? (
          <div className="tabular-nums">
            <span className="text-sm font-semibold text-[#FF5722]">
              +{format.number(user.reward)}
            </span>
            <span className="ms-1 text-[10px] text-fg-faint">{t("coinsUnit")}</span>
          </div>
        ) : (
          <span className="text-xs text-amber-600 dark:text-amber-400">{tCommon('pending')}</span>
        )}
      </div>
    </div>
  );
}
