"use client";

import React from "react";
import { PauseCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ServerInfo } from "../../dashboard/types";

interface SuspendedServerCardProps {
  server: ServerInfo;
}

export function SuspendedServerCard({ server }: SuspendedServerCardProps) {
  const t = useTranslations("Dashboard");
  const serverId = server.id;

  return (
    <div className="bg-surface border border-line-card rounded-2xl p-6 h-full flex flex-col">
      <div className="mb-4">
        <h3 className="text-lg font-semibold text-foreground truncate">{server.name}</h3>
      </div>
      
      <div className="text-center flex-1 flex flex-col justify-center">
        <div className="w-16 h-16 mx-auto mb-4 bg-surface-5 rounded-full flex items-center justify-center">
          <PauseCircle className="text-fg-muted w-8 h-8" />
        </div>
        <h4 className="text-fg-muted font-medium mb-2">{t("serverSuspended")}</h4>
        <p className="text-fg-muted text-sm mb-4">{t("serverSuspendedDesc")}</p>
        <div className="bg-surface-5 border border-line-subtle rounded-lg p-3">
          <p className="text-foreground font-mono text-sm">{t("serverId")}: {serverId}</p>
        </div>
      </div>
    </div>
  );
}

export default SuspendedServerCard;
