"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { Copy, ExternalLink, KeyRound, Link2, Mail, RefreshCw, ServerOff } from "lucide-react";
import { ErrorState, DashboardButton } from "@/components/ui/ErrorState";
import { useToast } from "@/components/ui/ToastProvider";
import { CredentialRow } from "./CredentialRow";
import { PanelSkeleton } from "@/components/skeletons";
import { usePanel } from "@/hooks/panel";

const ResetPasswordDrawer = dynamic(
  () => import("./ResetPasswordDrawer").then((mod) => mod.ResetPasswordDrawer),
  { ssr: false }
);

export function PanelContent() {
  const t = useTranslations("Panel");
  const tCommon = useTranslations("Common");
  const tBackendErrors = useTranslations("BackendErrors");
  const { showSuccess, showError } = useToast();
  const [isResetDrawerOpen, setIsResetDrawerOpen] = useState(false);

  const {
    panelData,
    password,
    loading,
    error,
    resetting,
    resetPassword: hookResetPassword,
  } = usePanel();

  const copyText = async (text: string, type: "email" | "password") => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === "email") {
        showSuccess(t("emailCopied"));
      } else {
        showSuccess(t("passwordCopied"));
      }
    } catch {
      showError(t("failedToCopy"));
    }
  };

  const launchPanel = () => {
    if (panelData?.panelUrl) {
      window.open(panelData.panelUrl, "_blank", "noopener,noreferrer");
    }
  };

  const handleConfirmReset = async () => {
    try {
      await hookResetPassword();
      setIsResetDrawerOpen(false);
      showSuccess(t("passwordResetSuccess"));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const errMsg = tBackendErrors.has(message)
        ? tBackendErrors(message)
        : (tBackendErrors.has("ERR_INTERNAL_SERVER") ? tBackendErrors("ERR_INTERNAL_SERVER") : (message || tCommon("error")));
      showError(errMsg);
    }
  };

  if (loading) return <PanelSkeleton />;

  if (error) {
    const isPanelDown =
      error === "ERR_PANEL_UNREACHABLE" ||
      error === "ERR_PANEL_UNAVAILABLE" ||
      error.toLowerCase().includes("unreachable") ||
      error.toLowerCase().includes("panel is down") ||
      error.toLowerCase().includes("offline");

    const isPending =
      !isPanelDown &&
      (error === "ERR_PROVISIONING_PENDING" ||
        error === "ERR_ACCOUNT_NOT_PROVISIONED" ||
        error.toLowerCase() === "pending");

    const displayError = (() => {
      if (
        error.toLowerCase() === "failed to fetch" ||
        error.toLowerCase().includes("network error") ||
        error === "ERR_NETWORK"
      ) {
        return "ERR_NETWORK";
      }
      return error;
    })();

    const translatedTitle = (() => {
      if (isPanelDown) {
        if (tBackendErrors.has("ERR_PANEL_UNAVAILABLE")) {
          return tBackendErrors("ERR_PANEL_UNAVAILABLE");
        }
        return tBackendErrors.has("ERR_PANEL_UNREACHABLE")
          ? tBackendErrors("ERR_PANEL_UNREACHABLE")
          : t("panelDownTitle");
      }
      if (tBackendErrors.has(displayError)) {
        return tBackendErrors(displayError);
      }
      return displayError;
    })();

    return (
      <ErrorState
        icon={
          isPanelDown ? (
            <ServerOff strokeWidth={1.5} className="w-[64px] h-[64px] sm:w-[80px] sm:h-[80px]" />
          ) : isPending ? (
            <RefreshCw strokeWidth={1.5} className="w-[64px] h-[64px] sm:w-[80px] sm:h-[80px]" />
          ) : (
            <KeyRound strokeWidth={1.5} className="w-[64px] h-[64px] sm:w-[80px] sm:h-[80px]" />
          )
        }
        kicker={
          isPanelDown ? t("panelDown") : isPending ? t("provisioning") : t("failedToFetch")
        }
        title={translatedTitle}
        description={
          <p>
            {isPanelDown
              ? t("panelDownDesc")
              : isPending
              ? t("provisioningDesc")
              : t("fetchErrorDesc")}
          </p>
        }
        buttons={
          <>
            <button
              onClick={() => window.location.reload()}
              className="flex items-center gap-2 bg-[#FF5722] text-white hover:bg-[#ff6939] px-4 py-2 rounded-md text-[13px] font-medium transition-colors"
            >
              <RefreshCw className="w-[14px] h-[14px]" />
              {tCommon("refresh")}
            </button>
            <DashboardButton variant="secondary" />
          </>
        }
      />
    );
  }

  const displayPassword = password || "••••••••••••••••";
  const displayPanelUrl = panelData?.panelUrl || t("notConfigured");

  return (
    <div className="flex flex-col h-full space-y-6">
      <section>
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-orange-500">{t("controlPanel")}</h1>
            <p className="mt-2 text-sm text-foreground/35">{t("controlPanelDesc")}</p>
          </div>
        </div>

        <div className="hidden gap-4 grid-cols-[minmax(250px,1fr)_1fr_120px] border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/20 md:grid">
          <span>{t("colCredential")}</span>
          <span>{t("colValue")}</span>
          <span className="text-right">{tCommon("action")}</span>
        </div>

        <div className="divide-y divide-foreground/[0.06]">
          <CredentialRow
            icon={<Mail className="h-4 w-4" />}
            label={tCommon("email")}
            description={t("emailAddressDesc")}
            value={panelData?.email || t("noEmailLinked")}
            action={
              <button
                type="button"
                onClick={() => copyText(panelData?.email || "", "email")}
                className="inline-flex h-8 items-center gap-2 rounded-md border border-line bg-surface-5 px-3 text-[11px] font-medium text-fg-dim transition hover:border-line-card hover:text-fg-body"
              >
                <Copy className="h-3.5 w-3.5" />
                {tCommon("copy")}
              </button>
            }
          />

          <CredentialRow
            icon={<KeyRound className="h-4 w-4" />}
            label={tCommon("password")}
            description={t("passwordDesc")}
            value={displayPassword}
            action={
              <div className="flex items-center gap-2">
                {password && (
                  <button
                    type="button"
                    onClick={() => copyText(password, "password")}
                    className="inline-flex h-8 items-center gap-2 rounded-md border border-line bg-surface-5 px-3 text-[11px] font-medium text-fg-dim transition hover:border-line-card hover:text-fg-body"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {tCommon("copy")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsResetDrawerOpen(true)}
                  disabled={resetting}
                  className="inline-flex h-8 items-center gap-2 rounded-md border border-line bg-surface-5 px-3 text-[11px] font-medium text-fg-dim transition hover:border-[#FF5722]/30 hover:text-[#FF5722] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${resetting ? "animate-spin" : ""}`} />
                  {resetting ? t("resetting") : t("reset")}
                </button>
              </div>
            }
          />

          <CredentialRow
            icon={<Link2 className="h-4 w-4" />}
            label={t("panelUrl")}
            description={t("panelUrlDesc")}
            value={displayPanelUrl}
            mono
            action={
              <button
                type="button"
                onClick={launchPanel}
                disabled={!panelData?.panelUrl}
                className="inline-flex h-8 items-center gap-2 rounded-md border border-[#FF5722]/20 bg-[#FF5722]/10 px-3 text-[11px] font-medium text-[#FF5722] transition hover:border-[#FF5722]/40 hover:bg-[#FF5722]/20 disabled:opacity-50"
              >
                {t("launch")}
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            }
          />
        </div>
      </section>

      <ResetPasswordDrawer
        isOpen={isResetDrawerOpen}
        onClose={() => setIsResetDrawerOpen(false)}
        onConfirm={handleConfirmReset}
        isLoading={resetting}
        username={panelData?.username}
        email={panelData?.email}
      />
    </div>
  );
}
