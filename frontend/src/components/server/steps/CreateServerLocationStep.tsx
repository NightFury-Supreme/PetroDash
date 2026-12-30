"use client";

import React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Globe, Crown, Activity, Server, Check, Lock, Coins } from "lucide-react";
import { SafeImage } from "@/components/ui";
import { formatCoins } from "@/utils/billing";
import type { LocationOption } from "@/hooks/server";

interface CreateServerLocationStepProps {
  locations: LocationOption[];
  selectedLocationId: string;
  violations: Record<string, string>;
  onSelectLocation: (locationId: string) => void;
  isHourly?: boolean;
}

export function CreateServerLocationStep({
  locations,
  selectedLocationId,
  violations,
  onSelectLocation,
  isHourly = false,
}: CreateServerLocationStepProps) {
  const t = useTranslations("Dashboard");
  const locale = useLocale();

  return (
    <section className="animate-in fade-in slide-in-from-right-4 duration-300">
      <h2 className="text-base font-semibold text-foreground">{t("location")}</h2>
      <p className="mt-0.5 text-sm text-fg-dim">{t("selectDeploymentLoc")}</p>

      <div className="mt-5 border-t border-foreground/[0.06] divide-y divide-foreground/[0.06]">
        {locations.map((loc) => {
          const isAllowed = Boolean(loc.isPlanAllowed);
          const selected = isAllowed && selectedLocationId === loc.id;
          const flagSource = loc.flag || loc.flagUrl;
          return (
            <button
              type="button"
              key={loc.id}
              onClick={() => isAllowed && onSelectLocation(loc.id)}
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
                      flagSource
                        ? flagSource.startsWith("http")
                          ? flagSource
                          : `${process.env.NEXT_PUBLIC_API_BASE || ""}${flagSource.startsWith("/") ? "" : "/"}${flagSource}`
                        : null
                    }
                    alt=""
                    className="w-full h-full object-contain rounded-[2px]"
                    fallback={<Globe className="text-fg-dim m-auto" size={18} />}
                  />
                </div>
                <div className="text-start flex flex-col items-start gap-0.5">
                  <div className="flex items-center gap-2">
                    <h3
                      className={`text-sm font-medium transition-colors ${
                        !isAllowed ? "text-fg-dim" : "text-fg-body group-hover:text-foreground"
                      }`}
                    >
                      {loc.name}
                    </h3>
                    {loc.allowedPlanNames && loc.allowedPlanNames.length > 0 && (
                      <div
                        title={t('requiresPlan', { plans: loc.allowedPlanNames.join(", ") })}
                        className="text-amber-600 dark:text-yellow-400 cursor-help drop-shadow-[0_0_8px_rgba(250,204,21,0.6)]"
                      >
                        <Crown size={14} fill="currentColor" />
                      </div>
                    )}
                  </div>
                  {(loc.description || loc.shortCode) && (
                    <p className={`text-[11px] ${!isAllowed ? "text-fg-subtle" : "text-fg-dim"}`}>
                      {loc.description
                        ? loc.description.length > 60
                          ? loc.description.slice(0, 60) + "..."
                          : loc.description
                        : loc.shortCode}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-4 ps-4 shrink-0">
                <div className={`flex flex-col items-end gap-1 text-xs ${!isAllowed ? "opacity-40 grayscale" : ""}`}>
                  {typeof loc.ping === "number" && (
                    <div
                      className={`flex items-center gap-1.5 font-medium ${
                        loc.ping < 0
                          ? "text-red-600 dark:text-red-400"
                          : loc.ping < 100
                          ? "text-green-600 dark:text-green-400"
                          : loc.ping < 200
                          ? "text-amber-600 dark:text-yellow-400"
                          : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      <Activity size={12} />
                      {loc.ping >= 0 ? `${loc.ping}ms` : t("statusUnreachable")}
                    </div>
                  )}
                  {typeof loc.serverCount === "number" && (
                    <div className="text-fg-dim flex items-center gap-1.5">
                      <Server size={12} className="opacity-70" />
                      <span>
                        {loc.serverCount}
                        {loc.serverLimit ? ` / ${loc.serverLimit}` : ""} {t("servers")}
                      </span>
                    </div>
                  )}
                  {isHourly && (
                    <div className="text-fg-secondary flex items-center gap-1 font-mono text-[11px]">
                      <Coins size={11} className="text-fg-dim" />
                      <span>
                        {Number(loc.hourlyRate || 0) > 0
                          ? `+${formatCoins(Number(loc.hourlyRate), locale)}/${t("billing.hrShort")}`
                          : t("billing.free")}
                      </span>
                    </div>
                  )}
                </div>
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
      {violations.locationId && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{violations.locationId}</p>}
    </section>
  );
}
