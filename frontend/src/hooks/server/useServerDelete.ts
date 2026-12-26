"use client";

import { useState, useCallback } from "react";
import { fetchWithRetry } from "@/utils/fetchWithRetry";
import { extractApiErrorCode } from "@/utils/api/parseApiError";
import { createApiUrl } from "@/utils/api/createApiUrl";
import { useToast } from "@/components/ui/ToastProvider";
import { useTranslations } from "next-intl";
import { fetchCurrentUser } from "@/utils/userCache";
import { clearServerCreateCache } from "./useServerCreate";

export function useServerDelete(onDeleted?: (serverId: string) => void) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const { showError, showSuccess } = useToast();
  const t = useTranslations("Dashboard");
  const tErrorBackend = useTranslations("BackendErrors");

  const deleteServer = useCallback(
    async (serverId: string, serverName: string) => {
      const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
      if (!token) {
        showError(t("authRequired"));
        return false;
      }

      setDeletingId(serverId);
      try {
        const response = await fetchWithRetry(
          createApiUrl(`/api/servers/${encodeURIComponent(serverId)}`).toString(),
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
          }
        );

        if (!response.ok) {
          const errorData = await response.json().catch((err) => {
            console.error("Failed to parse server delete error response:", err);
            return {};
          });
          throw new Error(extractApiErrorCode(errorData, "ERR_SERVER_DELETE_FAILED"));
        }

        if (onDeleted) onDeleted(serverId);
        clearServerCreateCache();
        void fetchCurrentUser({ force: true }).catch((err) => {
          console.error("Failed to refresh user after server deletion:", err);
        });
        window.dispatchEvent(new CustomEvent("servers:update"));
        window.dispatchEvent(new CustomEvent("resources:update"));
        window.dispatchEvent(new CustomEvent("user:refresh"));
        showSuccess(t("deleteServerSuccess", { name: serverName }));
        return true;
      } catch (e: unknown) {
        const errKey = e instanceof Error ? e.message : "ERR_INTERNAL_SERVER";
        const displayMsg = tErrorBackend.has(errKey)
          ? tErrorBackend(errKey)
          : errKey === "authRequired"
          ? t("authRequired")
          : tErrorBackend("ERR_INTERNAL_SERVER");
        showError(displayMsg);
        return false;
      } finally {
        setDeletingId(null);
      }
    },
    [onDeleted, showError, showSuccess, t, tErrorBackend]
  );

  return {
    deleteServer,
    deletingId,
  };
}
