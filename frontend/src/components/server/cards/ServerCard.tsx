"use client";

import React from "react";
import { Link } from "@/i18n/routing";
import { useFormatter, useTranslations } from "next-intl";
import {
  MapPin,
  Box,
  Cpu,
  HardDrive,
  Database,
  CircuitBoard,
  Archive,
  Network,
  Calendar,
  Ban,
  ExternalLink,
  Edit2,
  Trash2,
  Loader2,
} from "lucide-react";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { resolveServerStatusDisplay } from "@/components/server/manage/serverState";
import { isSafeHttpUrl, openSafeExternalUrl } from "@/utils/safeUrl";

export type ServerCardData = {
  id: string;
  name: string;
  status: string;
  userId?: {
    id: string;
    username: string;
    email: string;
  } | null;
  egg: {
    id: string;
    name: string;
  };
  location: {
    id: string;
    name: string;
  };
  limits: {
    diskMb: number;
    memoryMb: number;
    cpuPercent: number;
    backups: number;
    databases: number;
    allocations: number;
  };
  createdAt: string;
  clientUrl?: string;
  powerState?: string | null;
  suspended?: boolean;
  unreachable?: boolean;
};

export interface ServerCardProps {
  server: ServerCardData;
  showOwner?: boolean;
  showActions?: boolean;
  onDelete?: (serverId: string, serverName: string) => void;
  deleting?: string | null;
  editLink?: string;
  viewOwnerLink?: string;
  className?: string;
}

export function ServerCard({
  server,
  showActions = true,
  onDelete,
  deleting,
  editLink,
  className = "",
}: ServerCardProps) {
  const t = useTranslations("Dashboard");
  const tManage = useTranslations("ServerManage");
  const tCommon = useTranslations("Common");
  const format = useFormatter();

  const isSuspended = server.suspended || server.status?.toLowerCase() === "suspended";
  const statusDisplay = resolveServerStatusDisplay(
    server,
    {
      suspended: t("statusSuspended"),
      reinstalling: t("statusReinstalling"),
      creating: t("statusCreating"),
      queued: t("statusQueued"),
      unreachable: t("statusUnreachable"),
      active: tCommon("active"),
    },
    tManage
  );

  const safeClientUrl = isSafeHttpUrl(server.clientUrl) ? server.clientUrl : null;
  const createdDate = new Date(server.createdAt);
  const formattedCreated = Number.isNaN(createdDate.getTime())
    ? "—"
    : format.dateTime(createdDate, { year: "numeric", month: "short", day: "numeric" });

  return (
    <div
      className={`bg-surface border border-line-card rounded-xl overflow-hidden hover:bg-surface-hover transition-all duration-300 ${className}`}
    >
      <div className="p-4 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-lg font-bold text-foreground flex-1 truncate">{server.name}</h3>
          <StatusIndicator status={statusDisplay.status} label={statusDisplay.label} size="sm" className="shrink-0 pt-1" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex items-center gap-2">
            <div className="flex items-center justify-center shrink-0">
              <MapPin className="text-fg-muted w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs text-fg-muted">{t("location")}</div>
              <div className="text-sm font-medium text-foreground truncate">{server.location.name}</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center justify-center shrink-0">
              <Box className="text-fg-muted w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs text-fg-muted">{t("software")}</div>
              <div className="text-sm font-medium text-foreground truncate">{server.egg.name}</div>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="text-xs text-fg-muted font-medium">{t("includedResources")}</div>

          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3 sm:gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center shrink-0">
                  <Cpu className="text-fg-muted w-3.5 h-3.5" />
                </div>
                <div className="text-xs text-fg-muted w-12">{t("cpu")}</div>
                <div className="text-sm font-medium text-foreground">{server.limits.cpuPercent}%</div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center shrink-0">
                  <HardDrive className="text-fg-muted w-3.5 h-3.5" />
                </div>
                <div className="text-xs text-fg-muted w-12">{t("disk")}</div>
                <div className="text-sm font-medium text-foreground">{server.limits.diskMb} {t("mb")}</div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center shrink-0">
                  <Database className="text-fg-muted w-3.5 h-3.5" />
                </div>
                <div className="text-xs text-fg-muted w-12">{t("databases")}</div>
                <div className="text-sm font-medium text-foreground">{server.limits.databases}</div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center shrink-0">
                  <CircuitBoard className="text-fg-muted w-3.5 h-3.5" />
                </div>
                <div className="text-xs text-fg-muted w-12">{t("memory")}</div>
                <div className="text-sm font-medium text-foreground">{server.limits.memoryMb} {t("mb")}</div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center shrink-0">
                  <Archive className="text-fg-muted w-3.5 h-3.5" />
                </div>
                <div className="text-xs text-fg-muted w-12">{t("backups")}</div>
                <div className="text-sm font-medium text-foreground">{server.limits.backups}</div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center shrink-0">
                  <Network className="text-fg-muted w-3.5 h-3.5" />
                </div>
                <div className="text-xs text-fg-muted w-12">{t("ports")}</div>
                <div className="text-sm font-medium text-foreground">{server.limits.allocations}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line-card">
          <div className="text-xs text-fg-muted flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            <span>{tCommon("createdAt")}: {formattedCreated}</span>
          </div>

          {showActions && (
            <div className="flex items-center gap-2">
              {isSuspended ? (
                <div className="text-center px-2 py-1 bg-red-500/10 border border-red-500/30 rounded-lg flex items-center gap-1">
                  <Ban className="w-3 h-3 text-red-600 dark:text-red-400" />
                  <span className="text-red-600 dark:text-red-400 text-xs font-medium">{t("suspended")}</span>
                </div>
              ) : (
                <>
                  {safeClientUrl && (
                    <button
                      onClick={() => openSafeExternalUrl(safeClientUrl)}
                      className="bg-surface-sunken hover:bg-surface-highest text-foreground p-1.5 text-xs rounded-lg transition-colors"
                      title={t("openInPanel")}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {editLink && (
                    <Link
                      href={editLink}
                      className="bg-surface-sunken hover:bg-surface-highest text-foreground p-1.5 text-xs rounded-lg transition-colors"
                      title={tCommon("edit")}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </Link>
                  )}

                  {onDelete && (
                    <button
                      onClick={() => onDelete(server.id, server.name)}
                      disabled={deleting === server.id}
                      className="bg-red-600 hover:bg-red-700 disabled:bg-red-800 text-white p-1.5 text-xs rounded-lg transition-colors"
                      title={tCommon("delete")}
                    >
                      {deleting === server.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ServerCard;
