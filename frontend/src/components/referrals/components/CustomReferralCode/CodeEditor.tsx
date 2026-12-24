"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { X, Save, Loader2 } from "lucide-react";
import type { SaveStatus } from "../../types";

interface CodeEditorProps {
  readonly draftCode: string;
  readonly saveStatus: SaveStatus;
  readonly onChangeDraftCode: (val: string) => void;
  readonly onCancel: () => void;
  readonly onSave: () => void;
}

export function CodeEditor({
  draftCode,
  saveStatus,
  onChangeDraftCode,
  onCancel,
  onSave,
}: CodeEditorProps) {
  const t = useTranslations("Referrals");
  const tCommon = useTranslations('Common');
  const isSaving = saveStatus === "loading";

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const sanitized = e.target.value.toUpperCase().replace(/[^A-Z0-9-_]/g, "");
    onChangeDraftCode(sanitized);
  }

  return (
    <div className="mt-5 rounded-lg border border-line bg-surface-4 p-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex flex-1 items-center overflow-hidden rounded-md border border-foreground/[0.08] bg-surface-1">
          <span
            className="border-r border-foreground/[0.06] px-3 text-xs text-foreground/20 shrink-0"
            aria-hidden="true"
          >
            {t("codeLabel")}
          </span>
          <input
            type="text"
            value={draftCode}
            onChange={handleInputChange}
            maxLength={20}
            minLength={3}
            autoFocus
            aria-label={t("codeLabel")}
            className="h-10 min-w-0 flex-1 bg-transparent px-3 text-sm font-medium tracking-wider text-foreground outline-none placeholder:text-foreground/15 focus-visible:ring-0"
            placeholder={t("codePlaceholder")}
          />
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSaving}
            className="flex h-10 items-center gap-2 rounded-md border border-foreground/[0.07] px-4 text-xs text-foreground/40 transition hover:bg-foreground/[0.04] hover:text-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/20"
          >
            <X size={13} aria-hidden="true" />
            {tCommon('cancel')}
          </button>

          <button
            type="button"
            onClick={onSave}
            disabled={isSaving || draftCode.replace(/[^A-Z0-9-_]/g, "").length < 3}
            className="flex h-10 items-center gap-2 rounded-md px-4 text-xs font-medium text-white transition-all disabled:opacity-50 disabled:bg-surface-4 disabled:text-fg-dim disabled:border disabled:border-line bg-[#FF5722] hover:bg-[#E64D1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50"
          >
            {isSaving ? (
              <>
                <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                {tCommon('saving')}
              </>
            ) : (
              <>
                <Save size={13} aria-hidden="true" />
                {t("saveCode")}
              </>
            )}
          </button>
        </div>
      </div>

      <p className="mt-3 text-[10px] text-foreground/20">{t("linkAutoUpdates")}</p>
    </div>
  );
}
