"use client";

import React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Box, Server, Crown, Check, Lock, Coins } from "lucide-react";
import { SafeImage } from "@/components/ui";
import { formatCoins } from "@/utils/billing";
import type { EggOption } from "@/hooks/server";

interface CreateServerSoftwareStepProps {
  groupedEggs: Record<string, EggOption[]>;
  selectedEggId: string;
  violations: Record<string, string>;
  onSelectEgg: (eggId: string) => void;
  isHourly?: boolean;
}

export function CreateServerSoftwareStep({
  groupedEggs,
  selectedEggId,
  violations,
  onSelectEgg,
  isHourly = false,
}: CreateServerSoftwareStepProps) {
  const t = useTranslations("Dashboard");
  const locale = useLocale();

  return (
    <section className="animate-in fade-in slide-in-from-right-4 duration-300">
      <h2 className="text-base font-semibold text-foreground">{t("software")}</h2>
      <p className="mt-0.5 text-sm text-fg-dim">{t("selectSoftware")}</p>
      <div className="mt-5 space-y-6">
        {Object.entries(groupedEggs).map(([category, categoryEggs]) => (
          <div key={category} className="space-y-3">
            <h3 className="text-sm font-medium text-foreground px-2">{category}</h3>
            <div className="border-t border-foreground/[0.06] divide-y divide-foreground/[0.06]">
              {categoryEggs.map((egg) => {
                const isAllowed = Boolean(egg.isPlanAllowed);
                const selected = isAllowed && selectedEggId === egg.id;
                return (
                  <button
                    type="button"
                    key={egg.id}
                    onClick={() => isAllowed && onSelectEgg(egg.id)}
                    disabled={!isAllowed}
                    className={`w-full flex items-center justify-between py-3 px-2 group transition-colors ${
                      !isAllowed ? "cursor-not-allowed opacity-50" : "hover:bg-foreground/[0.02]"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-8 h-8 flex items-center justify-center shrink-0 relative ${
                          !isAllowed ? "opacity-40 grayscale" : ""
                        }`}
                      >
                        <SafeImage
                          src={
                            egg.icon
                              ? egg.icon.startsWith("http")
                                ? egg.icon
                                : `${process.env.NEXT_PUBLIC_API_BASE || ""}${egg.icon.startsWith("/") ? "" : "/"}${egg.icon}`
                              : null
                          }
                          alt=""
                          className="w-full h-full object-contain"
                          fallback={<Box className="text-fg-dim m-auto" size={18} />}
                        />
                      </div>
                      <div className="text-start flex flex-col items-start gap-1">
                        <div className="flex items-center gap-2">
                          <h3
                            className={`text-sm font-medium transition-colors ${
                              !isAllowed ? "text-fg-dim" : "text-fg-body group-hover:text-foreground"
                            }`}
                          >
                            {egg.name}
                          </h3>
                          {egg.allowedPlanNames && egg.allowedPlanNames.length > 0 && (
                            <div
                              title={t('requiresPlan', { plans: egg.allowedPlanNames.join(", ") })}
                              className="text-amber-600 dark:text-yellow-400 cursor-help drop-shadow-[0_0_8px_rgba(250,204,21,0.6)]"
                            >
                              <Crown size={14} fill="currentColor" />
                            </div>
                          )}
                          {egg.recommended && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider ${
                                !isAllowed
                                  ? "bg-emerald-500/5 text-emerald-500/50"
                                  : "bg-emerald-500/10 text-emerald-500"
                              }`}
                            >
                              {t("recommended")}
                            </span>
                          )}
                        </div>
                        <div
                          className={`flex flex-col gap-1.5 text-[11px] ${
                            !isAllowed ? "text-fg-subtle" : "text-fg-dim"
                          }`}
                        >
                          <p className="line-clamp-2 leading-snug">{egg.description}</p>
                          {typeof egg.serverCount === "number" && egg.serverCount > 0 && (
                            <span className="flex items-center gap-1 text-fg-muted">
                              <Server size={10} />
                              {egg.serverCount} {egg.serverCount === 1 ? t("server") : t("servers")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 ps-4 shrink-0">
                      {isHourly && (
                        <span className="flex items-center gap-1 font-mono text-[11px] text-fg-secondary">
                          <Coins size={11} className="text-fg-dim" />
                          {Number(egg.hourlyRate || 0) > 0
                            ? `+${formatCoins(Number(egg.hourlyRate), locale)}/${t("billing.hrShort")}`
                            : t("billing.free")}
                        </span>
                      )}
                      {!isAllowed ? (
                        <div className="flex h-5 w-5 items-center justify-center text-fg-dim">
                          <Lock size={12} />
                        </div>
                      ) : (
                        <div
                          className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                            selected
                              ? "border-[#FF5722] bg-[#FF5722]"
                              : "border-foreground/20 group-hover:border-foreground/40 bg-transparent"
                          }`}
                        >
                          {selected && <Check size={10} className="text-white" strokeWidth={3} />}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {violations.eggId && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{violations.eggId}</p>}
    </section>
  );
}
