"use client";

import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Infinity } from "lucide-react";
import type { EarnMethod, EarnMethodStatus, EarnMethodConfig } from "@/hooks/earn";

function formatSeconds(s: number) {
  if (!Number.isFinite(s) || s <= 0) return "0s";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  const parts: string[] = [];
  if (h) parts.push(`${h}h`);
  if (m) parts.push(`${m}m`);
  if (!h && !m) parts.push(`${sec}s`);
  return parts.join(" ");
}

interface EarnMethodCardProps {
  method: EarnMethod;
  title: string;
  icon: ReactNode;
  config: EarnMethodConfig;
  status: EarnMethodStatus;
  onStart: () => void;
  starting: boolean;
  cols: string;
}

export function EarnMethodCard({
  method,
  title,
  icon,
  config,
  status,
  onStart,
  starting,
  cols,
}: EarnMethodCardProps) {
  const t = useTranslations("Earn");
  const format = useFormatter();
  const disabled = !config.enabled;

  const rewardCoins = Number(status.rewardCoins || config.coins);
  const todayClaims = Number(status.todayClaims || 0);
  const maxClaims = Number(status.maxClaimsPerDay || config.maxClaimsPerDay || 0);
  const retryAfter = Number(status.retryAfterSeconds || 0);
  const subtitle = method === "linkvertise" ? t("linkvertiseDesc") : t("defaultDesc");

  const actionDisabled =
    disabled ||
    starting ||
    status.state === "cooldown" ||
    status.state === "limit_reached" ||
    status.state === "verifying";

  const actionLabel = () => {
    if (starting) return t("starting");
    if (status.state === "cooldown") return t("cooldownTime", { time: formatSeconds(retryAfter) });
    if (status.state === "limit_reached") return t("limitReached");
    if (status.state === "verifying") return t("verifying");
    if (status.state === "waiting" || status.state === "in_progress" || status.state === "claimable") {
      return t("continue");
    }
    return t("start");
  };

  return (
    <div className={`group flex flex-col gap-3 px-4 py-4 sm:px-5 transition hover:bg-foreground/[0.015] lg:grid lg:gap-4 ${cols} lg:items-center`}>
      <div className="flex items-start justify-between gap-3 lg:contents">
        <div className="flex min-w-0 items-start gap-3 lg:items-center">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center">
            {icon}
          </div>
          <div className="min-w-0">
            <span className="block truncate text-sm font-medium text-foreground lg:text-fg-body">{title}</span>
            <span className="mt-0.5 block line-clamp-2 text-xs text-fg-dim lg:truncate">{subtitle || t("ready")}</span>
          </div>
        </div>

        <div className="shrink-0 pt-0.5 text-end lg:hidden tabular-nums">
          <span className="text-sm font-semibold text-foreground whitespace-nowrap">
            {rewardCoins ? `${format.number(rewardCoins)} ${t("coinsUnit")}` : t("variable")}
          </span>
        </div>
      </div>

      <div className="hidden min-w-0 lg:block">
        <span className="text-sm text-fg-secondary tabular-nums">
          {rewardCoins ? `${format.number(rewardCoins)} ${t("coinsUnit")}` : t("variable")}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 ps-11 lg:contents lg:ps-0">
        <div className="min-w-0">
          <p className="mb-0.5 text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint lg:hidden">{t("dailyLimit")}</p>
          <span className="flex items-center gap-1 text-xs font-medium text-fg-secondary tabular-nums lg:text-sm lg:font-normal lg:text-fg-muted">
            {format.number(todayClaims)} / {maxClaims ? format.number(maxClaims) : <Infinity size={14} className="inline-block opacity-70" />}
          </span>
        </div>

        <div className="min-w-0">
          <p className="mb-0.5 text-[9px] font-medium uppercase tracking-[0.13em] text-fg-faint lg:hidden">{t("cooldown")}</p>
          <span className="text-xs font-medium text-fg-secondary tabular-nums lg:text-sm lg:font-normal lg:text-fg-muted">
            {status.state === "cooldown"
              ? formatSeconds(retryAfter)
              : formatSeconds(Number(config.cooldownSeconds || 0))}
          </span>
        </div>
      </div>

      <div className="flex justify-end min-w-0 lg:block lg:text-end">
        {!config.enabled ? (
          <span className="text-xs text-fg-faint">{t("disabled")}</span>
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={onStart}
              disabled={actionDisabled}
              className="inline-flex h-8 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#FF5722] px-4 text-xs font-medium text-white transition-colors hover:bg-[#ff6939] disabled:cursor-not-allowed disabled:bg-foreground/[0.06] disabled:text-fg-faint"
            >
              {actionLabel()}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
