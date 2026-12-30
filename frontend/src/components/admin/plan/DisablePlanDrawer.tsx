"use client";

import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { useToast } from "@/components/ui/ToastProvider";
import { useTranslations } from "next-intl";

interface DisablePlanDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  planName: string;
  planDescription?: string;
}

export function DisablePlanDrawer({
  isOpen,
  onClose,
  onConfirm,
  planName,
  planDescription,
}: DisablePlanDrawerProps) {
  const [isDisabling, setIsDisabling] = useState(false);
  const { showError } = useToast();
  const t = useTranslations("Admin.plan");
  const tCommon = useTranslations("Common");
  const tErrorBackend = useTranslations("BackendErrors");

  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setIsDisabling(false);
    }
  }

  const handleConfirm = async () => {
    setIsDisabling(true);
    try {
      await onConfirm();
      setIsDisabling(false);
      onClose();
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : "";
      showError(errMsg && tErrorBackend.has(errMsg) ? tErrorBackend(errMsg) : (errMsg || tCommon("error")));
      setIsDisabling(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      closeOnEscape={!isDisabling}
      title={t("disablePlanTitle")}
      subtitle={t("disablePlanSubtitle")}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isDisabling}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-all ${
              isDisabling
                ? "bg-surface-1 text-fg-faint cursor-not-allowed"
                : "bg-amber-500 text-black hover:bg-amber-400 shadow-sm"
            }`}
          >
            {isDisabling && <Loader2 size={14} className="animate-spin shrink-0" />}
            <span>{t("disablePlan")}</span>
          </button>
        </div>
      }
    >
      <div className="border-b border-foreground/[0.07] pb-6 mb-8 mt-2">
        <h2 className="text-[16px] font-semibold text-fg-body truncate leading-snug">
          {planName}
        </h2>
        {planDescription && (
          <p className="mt-0.5 text-[11px] font-medium text-fg-dim truncate">
            {planDescription}
          </p>
        )}
      </div>

      <div className="border-s-2 border-amber-500 ps-4 py-1 mb-6">
        <ul className="space-y-2">
          <li className="flex items-start gap-2.5 text-xs text-fg-muted">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
            <span>{t("disableWarning1")}</span>
          </li>
          <li className="flex items-start gap-2.5 text-xs text-fg-muted">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
            <span>{t("disableWarning2")}</span>
          </li>
          <li className="flex items-start gap-2.5 text-xs text-fg-muted">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
            <span>{t("disableWarning3")}</span>
          </li>
        </ul>
      </div>
    </Drawer>
  );
}

export default DisablePlanDrawer;
