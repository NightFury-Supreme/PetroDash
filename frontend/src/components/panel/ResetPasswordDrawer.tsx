"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import type { ResetPasswordDrawerProps } from "./types";

export function ResetPasswordDrawer({
  isOpen,
  onClose,
  onConfirm,
  isLoading,
  username,
  email,
}: ResetPasswordDrawerProps) {
  const t = useTranslations("Panel");
  const tCommon = useTranslations("Common");

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t("resetPanelPasswordTitle")}
      subtitle={t("resetPanelPasswordSubtitle")}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-line px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-fg-dim transition-colors hover:bg-surface-4 hover:text-foreground disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {tCommon("cancel")}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] border border-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-all hover:bg-[#F4511E] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <>
                <Loader2 size={14} className="animate-spin shrink-0" />
                {t("resetting")}
              </>
            ) : (
              <>
                <RefreshCw size={14} className="shrink-0" />
                {t("resetPasswordConfirm")}
              </>
            )}
          </button>
        </div>
      }
    >
      <div className="space-y-5 sm:space-y-6">
        {(username || email) && (
          <div className="border-b border-foreground/[0.07] pb-5">
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-fg-body truncate leading-snug">
                {username || t("noEmailLinked")}
              </h2>
              {email && (
                <p className="mt-0.5 text-xs text-fg-dim truncate">{email}</p>
              )}
            </div>
          </div>
        )}

        <div className="border-s-2 border-[#FF5722] ps-4 py-1">
          <div className="flex items-center gap-2 text-[#FF5722] mb-3">
            <AlertTriangle size={14} className="shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider">
              {t("resetWarningTitle")}
            </span>
          </div>
          <ul className="space-y-2">
            <li className="flex items-start gap-2.5 text-xs text-fg-muted">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#FF5722]" />
              <span>{t("resetWarningPoint1")}</span>
            </li>
            <li className="flex items-start gap-2.5 text-xs text-fg-muted">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#FF5722]" />
              <span>{t("resetWarningPoint2")}</span>
            </li>
            <li className="flex items-start gap-2.5 text-xs text-fg-muted">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#FF5722]" />
              <span>{t("resetWarningPoint3")}</span>
            </li>
          </ul>
        </div>

        <p className="text-xs text-fg-muted leading-relaxed">
          {t("resetPanelPasswordBody")}
        </p>
      </div>
    </Drawer>
  );
}
