"use client";

import React from "react";
import { useTranslations } from "next-intl";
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
  const safeInviteUrl = getSafeHttpUrl(server.inviteUrl);

  let subtitle = t("discordJoinDesc");
  if (status.state === "claimed") subtitle = t("discordClaimedDesc");
  else if (status.state === "unconfigured") subtitle = t("discordUnavailableDesc");
  else if (status.state === "unlinked") {
    subtitle = status.oauthEnabled ? t("discordLinkDesc") : t("discordOAuthDisabledDesc");
  }

  return (
    <div className={`group grid grid-cols-1 gap-4 px-5 py-4 transition hover:bg-foreground/[0.015] ${cols} lg:items-center`}>
      <div className="min-w-0 flex items-center gap-3">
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
          <p className="mb-1 text-[9px] uppercase tracking-[0.13em] text-foreground/25 lg:hidden">{t("serverCol")}</p>
          <span className="block truncate text-sm font-medium text-fg-body">
            {server.name || t("discordTitle")}
          </span>
          <span className="block truncate text-xs text-fg-dim mt-0.5">{subtitle}</span>
        </div>
      </div>

      <div className="min-w-0">
        <p className="mb-1 text-[9px] uppercase tracking-[0.13em] text-foreground/25 lg:hidden">{t("reward")}</p>
        <span className="text-sm text-fg-secondary tabular-nums">
          {Number(status.rewardCoins || server.coins)} {t("coinsUnit")}
        </span>
      </div>

      <div className="min-w-0 lg:text-end mt-1 lg:mt-0">
        <div className="flex flex-wrap items-center lg:justify-end gap-2">
          {status.state === "claimed" && (
            <StatusIndicator status="active" label={t("claimed")} size="sm" />
          )}
          {status.state === "unconfigured" && (
            <span className="text-xs text-fg-faint">{t("unavailable")}</span>
          )}
          {status.state === "unlinked" && (
            <span className="text-xs text-fg-faint">
              {status.oauthEnabled ? t("linkRequired") : t("unavailable")}
            </span>
          )}
          {status.state === "ready" && (
            <>
              {safeInviteUrl && (
                <a
                  href={safeInviteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-foreground/[0.08] bg-foreground/[0.03] text-fg-secondary hover:bg-foreground/[0.07] hover:text-foreground transition-colors"
                >
                  <ExternalLink size={12} />
                  {t("joinServer")}
                </a>
              )}
              <button
                type="button"
                onClick={onClaim}
                disabled={claiming}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors bg-[#FF5722] text-white hover:bg-[#ff6939] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {claiming && <Loader2 size={12} className="animate-spin" />}
                {claiming ? t("verifying") : t("verifyAndClaim")}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
