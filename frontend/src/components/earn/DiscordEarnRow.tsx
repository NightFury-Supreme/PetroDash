"use client";

import React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ExternalLink, Loader2 } from "lucide-react";
import { DiscordIcon, SafeImage, StatusIndicator } from "@/components/ui";
import { getSafeHttpUrl } from "@/utils/safeUrl";
import type { DiscordEarnConfig, DiscordEarnStatus } from "@/hooks/earn";

interface DiscordEarnRowProps {
  server: DiscordEarnConfig;
  status: DiscordEarnStatus;
  claiming: boolean;
  onClaim: () => void;
  cols: string;
}

export function DiscordEarnRow({
  server,
  status,
  claiming,
  onClaim,
  cols,
}: DiscordEarnRowProps) {
  const t = useTranslations("Earn");
  const format = useFormatter();
  const safeInviteUrl = getSafeHttpUrl(server.inviteUrl);
  const rewardLabel = `${format.number(Number(status.rewardCoins || server.coins))} ${t("coinsUnit")}`;
  const isReady = status.state === "ready";

  let subtitle = t("discordJoinDesc");
  if (status.state === "claimed") subtitle = t("discordClaimedDesc");
  else if (status.state === "unconfigured") subtitle = t("discordUnavailableDesc");
  else if (status.state === "unlinked") {
    subtitle = status.oauthEnabled ? t("discordLinkDesc") : t("discordOAuthDisabledDesc");
  }

  const renderStatus = () => {
    if (status.state === "claimed") {
      return <StatusIndicator status="active" label={t("claimed")} size="sm" />;
    }
    if (status.state === "unconfigured") {
      return <span className="text-xs text-fg-faint">{t("unavailable")}</span>;
    }
    if (status.state === "unlinked") {
      return (
        <span className="text-xs text-fg-faint">
          {status.oauthEnabled ? t("linkRequired") : t("unavailable")}
        </span>
      );
    }
    return null;
  };

  return (
    <div className={`group flex flex-col gap-3 px-4 py-4 sm:px-5 transition hover:bg-foreground/[0.015] lg:grid lg:gap-4 ${cols} lg:items-center`}>
      <div className="flex items-start justify-between gap-3 lg:contents">
        <div className="flex min-w-0 items-start gap-3 lg:items-center">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center">
            {server.iconUrl ? (
              <SafeImage
                src={server.iconUrl}
                alt={server.name || t("discordTitle")}
                className="h-7 w-7 rounded-full object-cover"
                fallback={<DiscordIcon size={26} className="text-[#5865F2]" />}
              />
            ) : (
              <DiscordIcon size={26} className="text-[#5865F2]" />
            )}
          </div>
          <div className="min-w-0">
            <span className="block truncate text-sm font-medium text-foreground lg:text-fg-body">
              {server.name || t("discordTitle")}
            </span>
            <span className="mt-0.5 block line-clamp-2 text-xs text-fg-dim lg:truncate">{subtitle}</span>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1 pt-0.5 text-end lg:hidden">
          <span className="whitespace-nowrap text-sm font-semibold text-foreground tabular-nums">
            {rewardLabel}
          </span>
          {!isReady && renderStatus()}
        </div>
      </div>

      <div className="hidden min-w-0 lg:block">
        <span className="text-sm text-fg-secondary tabular-nums">
          {rewardLabel}
        </span>
      </div>

      <div className={`${isReady ? "flex" : "hidden lg:flex"} min-w-0 flex-wrap items-center justify-end gap-2 lg:flex-nowrap`}>
        {!isReady && renderStatus()}
        {isReady && (
          <>
            {safeInviteUrl && (
              <a
                href={safeInviteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-foreground/[0.08] bg-foreground/[0.03] px-3 text-xs font-medium text-fg-secondary transition-colors hover:bg-foreground/[0.07] hover:text-foreground"
              >
                <ExternalLink size={12} />
                {t("joinServer")}
              </a>
            )}
            <button
              type="button"
              onClick={onClaim}
              disabled={claiming}
              className="inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-[#FF5722] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#ff6939] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {claiming && <Loader2 size={12} className="animate-spin" />}
              {claiming ? t("verifying") : t("verifyAndClaim")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
