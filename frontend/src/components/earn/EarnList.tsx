"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Coins, Loader2 } from "lucide-react";
import { LinkvertiseIcon, DiscordIcon } from "@/components/ui";
import { ErrorState, DashboardButton, GoBackButton } from "@/components/ui/ErrorState";
import { EarnMethodCard } from "./EarnMethodCard";
import { DiscordEarnRow } from "./DiscordEarnRow";
import type { EarnApiResponse } from "@/hooks/earn";

interface EarnListProps {
  canShow: boolean;
  data: EarnApiResponse | null;
  showLinkvertise: boolean;
  showDiscord: boolean;
  starting: string | null;
  claiming: string | null;
  linkingDiscord: boolean;
  onStart: (method: "linkvertise") => void;
  onClaimDiscord: (serverId: string) => void;
  onLinkDiscord: () => void;
}

export function EarnList({
  canShow,
  data,
  showLinkvertise,
  showDiscord,
  starting,
  claiming,
  linkingDiscord,
  onStart,
  onClaimDiscord,
  onLinkDiscord,
}: EarnListProps) {
  const t = useTranslations("Earn");
  const taskCols = "lg:grid-cols-[2fr_120px_110px_120px_180px]";
  const communityCols = "lg:grid-cols-[2fr_140px_260px]";

  if (!canShow) {
    return (
      <ErrorState
        icon={<Coins strokeWidth={1.5} className="w-[64px] h-[64px] sm:w-[80px] sm:h-[80px]" />}
        kicker={t("notAvailable")}
        title={t("earnDisabled")}
        description={<p>{t("earnDisabledDesc")}</p>}
        buttons={<><DashboardButton /><GoBackButton /></>}
      />
    );
  }

  if (!data?.config || !data?.status) return null;

  const discordServers = (data.config.discordServers || []).filter((s) => s.enabled);

  if (!showLinkvertise && !showDiscord) {
    return (
      <ErrorState
        icon={<Coins strokeWidth={1.5} className="w-[64px] h-[64px] sm:w-[80px] sm:h-[80px]" />}
        kicker={t("empty")}
        title={t("noMethods")}
        description={<p>{t("noMethodsDesc")}</p>}
        buttons={<><DashboardButton /><GoBackButton /></>}
      />
    );
  }

  const statuses = discordServers
    .map((s) => data.status.discordServers?.[s.id])
    .filter((st): st is NonNullable<typeof st> => Boolean(st));
  const anyLinked = statuses.some((st) => st.linked);
  const anyOAuthEnabled = statuses.some((st) => st.oauthEnabled);
  const needsLink = !anyLinked && statuses.some((st) => st.state === "unlinked");

  return (
    <div className="space-y-10 animate-in fade-in duration-200">
      {showLinkvertise && (
        <section>
          <div className="mb-4">
            <h2 className="text-base font-semibold text-foreground">{t("tasksTitle")}</h2>
            <p className="mt-1 text-xs text-fg-dim">{t("tasksSubtitle")}</p>
          </div>

          <div className="w-full">
            <div className={`hidden gap-4 lg:grid ${taskCols} border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/25`}>
              <span>{t("method")}</span>
              <span>{t("reward")}</span>
              <span>{t("dailyLimit")}</span>
              <span>{t("cooldown")}</span>
              <span className="text-end">{t("action")}</span>
            </div>

            <div className="divide-y divide-foreground/[0.06] border-b border-foreground/[0.06]">
              <EarnMethodCard
                method="linkvertise"
                title="Linkvertise"
                icon={<LinkvertiseIcon size={24} />}
                config={data.config.linkvertise}
                status={data.status.linkvertise}
                starting={starting === "linkvertise"}
                onStart={() => onStart("linkvertise")}
                cols={taskCols}
              />
            </div>
          </div>
        </section>
      )}

      {showDiscord && (
        <section>
          <div className="mb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">{t("communityTitle")}</h2>
              <p className="mt-1 text-xs text-fg-dim">{t("communitySubtitle")}</p>
            </div>
            <div className="shrink-0">
              {needsLink && anyOAuthEnabled ? (
                <button
                  type="button"
                  onClick={onLinkDiscord}
                  disabled={linkingDiscord}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium bg-[#5865F2] text-white hover:bg-[#4752C4] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {linkingDiscord ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <DiscordIcon size={14} />
                  )}
                  {linkingDiscord ? t("linking") : t("linkDiscord")}
                </button>
              ) : needsLink ? (
                <span className="text-xs text-fg-faint">{t("oauthDisabledShort")}</span>
              ) : null}
            </div>
          </div>

          <div className="w-full">
            <div className={`hidden gap-4 lg:grid ${communityCols} border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/25`}>
              <span>{t("serverCol")}</span>
              <span>{t("reward")}</span>
              <span className="text-end">{t("action")}</span>
            </div>

            <div className="divide-y divide-foreground/[0.06] border-b border-foreground/[0.06]">
              {discordServers.map((srv) => {
                const st = data.status.discordServers?.[srv.id];
                if (!st) return null;
                return (
                  <DiscordEarnRow
                    key={srv.id}
                    server={srv}
                    status={st}
                    claiming={claiming === `discord:${srv.id}`}
                    onClaim={() => onClaimDiscord(srv.id)}
                    cols={communityCols}
                  />
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
