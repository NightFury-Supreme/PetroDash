"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/ui/ToastProvider";
import { notifyTabUrlChange } from "@/hooks/useTabQueryParam";

export function useProfileOAuthCallback() {
  const t = useTranslations("Profile");
  const tErrorBackend = useTranslations("BackendErrors");
  const { showError, showSuccess } = useToast();
  const oauthHandledRef = useRef(false);

  useEffect(() => {
    if (oauthHandledRef.current || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const linkedParam = params.get("linked");
    const errParam = params.get("error");
    if (!linkedParam && !errParam) return;
    oauthHandledRef.current = true;
    if (linkedParam === "discord" || linkedParam === "google") {
      params.set("tab", "linked");
      showSuccess(t("linked.linkedSuccess", { provider: linkedParam === "discord" ? "Discord" : "Google" }));
      window.dispatchEvent(new CustomEvent("user:refresh"));
    } else if (errParam) {
      if (params.get("linked")) params.set("tab", "linked");
      showError(tErrorBackend.has(errParam) ? tErrorBackend(errParam) : t("linked.linkFailed"));
    }
    params.delete("linked");
    params.delete("discordLinked");
    params.delete("error");
    const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}`;
    window.history.replaceState(window.history.state, "", next);
    notifyTabUrlChange();
  }, [showError, showSuccess, t, tErrorBackend]);
}
