"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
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
    <div className={`group grid grid-cols-1 gap-4 px-5 py-4 transition hover:bg-foreground/[0.015] ${cols} lg:items-center`}>
      <div className="min-w-0 flex items-center gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-[9px] uppercase tracking-[0.13em] text-foreground/25 lg:hidden">{t("method")}</p>
          <span className="block truncate text-sm font-medium text-fg-body">{title}</span>
          <span className="block truncate text-xs text-fg-dim mt-0.5">{subtitle || t("ready")}</span>
        </div>
      </div>

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-[0.13em] text-foreground/25 lg:hidden">{t("reward")}</p>
        <span className="text-sm text-fg-secondary tabular-nums">
          {rewardCoins ? `${rewardCoins} ${t("coinsUnit")}` : t("variable")}
        </span>
      </div>

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-[0.13em] text-foreground/25 lg:hidden">{t("dailyLimit")}</p>
        <span className="text-sm text-fg-muted flex items-center gap-1 tabular-nums">
          {todayClaims} / {maxClaims || <Infinity size={14} className="inline-block opacity-70" />}
        </span>
      </div>

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-[0.13em] text-foreground/25 lg:hidden">{t("cooldown")}</p>
        <span className="text-sm text-fg-muted tabular-nums">
          {status.state === "cooldown"
            ? formatSeconds(retryAfter)
            : formatSeconds(Number(config.cooldownSeconds || 0))}
        </span>
      </div>

      <div className="min-w-0 lg:text-end mt-1 lg:mt-0">
        {!config.enabled ? (
          <span className="text-xs text-fg-faint">{t("disabled")}</span>
        ) : (
          <div className="flex flex-wrap lg:justify-end gap-2">
            <button
              type="button"
              onClick={onStart}
              disabled={actionDisabled}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors bg-[#FF5722] text-white hover:bg-[#ff6939] disabled:bg-foreground/[0.06] disabled:text-fg-faint disabled:cursor-not-allowed"
            >
              {actionLabel()}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
