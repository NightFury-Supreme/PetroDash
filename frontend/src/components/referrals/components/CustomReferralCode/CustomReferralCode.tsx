"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Pencil, Lock } from "lucide-react";
import { CodeEditor } from "./CodeEditor";
import type { SaveStatus } from "../../types";

interface CustomReferralCodeProps {
  readonly unlocked: boolean;
  readonly threshold: number;
  readonly editingCode: boolean;
  readonly draftCode: string;
  readonly saveStatus: SaveStatus;
  readonly onStartEditing: () => void;
  readonly onCancelEditing: () => void;
  readonly onChangeDraftCode: (val: string) => void;
  readonly onSaveCode: () => void;
}

export function CustomReferralCode({
  unlocked,
  threshold,
  editingCode,
  draftCode,
  saveStatus,
  onStartEditing,
  onCancelEditing,
  onChangeDraftCode,
  onSaveCode,
}: CustomReferralCodeProps) {
  const t = useTranslations("Referrals");

  return (
    <section
      aria-label={t("customCode")}
      className="border-t border-foreground/[0.06] pt-6 sm:pt-7"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
        <div className="flex min-w-0 items-start gap-3">
          <div className="mt-0.5 shrink-0" aria-hidden="true">
            {unlocked ? (
              <Pencil size={15} className="text-[#FF5722]" />
            ) : (
              <Lock size={15} className="text-fg-faint" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground">{t("customCode")}</h2>
              {unlocked && (
                <span className="rounded-full bg-[#FF5722]/10 px-2 py-0.5 text-[9px] font-medium uppercase tracking-wider text-[#FF5722]">
                  {t("unlocked")}
                </span>
              )}
            </div>

            <p className="mt-1 text-xs text-fg-dim">
              {unlocked
                ? t("unlockedDescription", { threshold })
                : t("lockedDescription", { threshold })}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={!unlocked}
          onClick={onStartEditing}
          aria-label={unlocked ? t("editCode") : t("locked")}
          aria-disabled={!unlocked}
          className={`inline-flex h-8 sm:h-9 shrink-0 self-start sm:self-auto items-center justify-center gap-1.5 rounded-md border px-3.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]/50 ${
            unlocked
              ? "border-line-subtle bg-surface-5 text-fg-secondary hover:border-[#FF5722]/30 hover:bg-[#FF5722]/[0.06] hover:text-[#FF5722]"
              : "cursor-not-allowed border-foreground/[0.06] bg-transparent text-fg-faint"
          }`}
        >
          {unlocked ? (
            <>
              <Pencil size={12} aria-hidden="true" />
              {t("editCode")}
            </>
          ) : (
            <>
              <Lock size={12} aria-hidden="true" />
              {t("locked")}
            </>
          )}
        </button>
      </div>

      {editingCode && unlocked && (
        <CodeEditor
          draftCode={draftCode}
          saveStatus={saveStatus}
          onChangeDraftCode={onChangeDraftCode}
          onCancel={onCancelEditing}
          onSave={onSaveCode}
        />
      )}
    </section>
  );
}
