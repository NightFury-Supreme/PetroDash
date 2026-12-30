"use client";

import { useState, ReactNode } from "react";
import { AlertTriangle, Loader2, X } from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";

interface DeleteDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  entityType: string;
  entityName: string;
  entityContent?: ReactNode;
  entitySubText?: string;
  icon?: ReactNode;
  warningPoints?: string[];
  requireConfirmText?: boolean;
}

import { useToast } from "@/components/ui/ToastProvider";
import { useTranslations } from "next-intl";

export function DeleteDrawer({
  isOpen,
  onClose,
  onConfirm,
  entityType,
  entityName,
  entityContent,
  entitySubText,
  icon,
  warningPoints,
  requireConfirmText = true,
}: DeleteDrawerProps) {
  const [confirmText, setConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [snapshot, setSnapshot] = useState({
    entityType,
    entityName,
    entityContent,
    entitySubText,
    icon,
    warningPoints,
  });
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const { showError } = useToast();
  const t = useTranslations('UI.deleteDrawer');
  const tErrorBackend = useTranslations('BackendErrors');

  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setConfirmText("");
      setIsDeleting(false);
      setSnapshot({
        entityType,
        entityName,
        entityContent,
        entitySubText,
        icon,
        warningPoints,
      });
    }
  } else if (
    isOpen &&
    (snapshot.entityType !== entityType ||
      snapshot.entityName !== entityName ||
      snapshot.entitySubText !== entitySubText)
  ) {
    setSnapshot({
      entityType,
      entityName,
      entityContent,
      entitySubText,
      icon,
      warningPoints,
    });
  }

  const displayEntityType = isOpen ? entityType : snapshot.entityType;
  const displayEntityName = isOpen ? entityName : snapshot.entityName;
  const displayEntityContent = isOpen ? entityContent : snapshot.entityContent;
  const displayEntitySubText = isOpen ? entitySubText : snapshot.entitySubText;
  const displayIcon = isOpen ? icon : snapshot.icon;
  const displayWarningPoints = isOpen ? warningPoints : snapshot.warningPoints;

  const handleConfirm = async () => {
    if (requireConfirmText && confirmText.trim().toLowerCase() !== displayEntityName.trim().toLowerCase()) return;
    setIsDeleting(true);
    try {
      await onConfirm();
      setIsDeleting(false);
      onClose();
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : '';
      const translatedMsg =
        errMsg && tErrorBackend.has(errMsg)
          ? tErrorBackend(errMsg)
          : errMsg || t('failedToDelete', { type: displayEntityType.toLowerCase() });
      showError(translatedMsg);
      setIsDeleting(false);
    }
  };

  const isConfirmDisabled = requireConfirmText && confirmText.trim().toLowerCase() !== displayEntityName.trim().toLowerCase();

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      closeOnEscape={!isDeleting}
      title={t('title', { type: displayEntityType })}
      subtitle={t('subtitle', { type: displayEntityType.toLowerCase() })}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            onClick={handleConfirm}
            disabled={isConfirmDisabled || isDeleting}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
              isConfirmDisabled || isDeleting
                ? "bg-surface-1 text-fg-faint cursor-not-allowed"
                : "bg-red-500 text-white hover:bg-red-600 shadow-sm"
            }`}
          >
            {isDeleting ? (
              <Loader2 size={14} className="animate-spin shrink-0" />
            ) : (
              <X size={14} className="shrink-0" />
            )}
            {t('deleteBtn', { type: displayEntityType })}
          </button>
        </div>
      }
    >
      <div className="border-b border-foreground/[0.07] pb-6 mb-8 mt-2">
        <div className="flex flex-row items-center gap-5">
          {displayIcon && (
            <div className="flex shrink-0 items-center justify-center text-fg-secondary">
              {displayIcon}
            </div>
          )}
          <div className="flex-1 min-w-0">
            {displayEntityContent ? (
              displayEntityContent
            ) : (
              <h2 className="text-[16px] font-semibold text-fg-body truncate leading-snug">{displayEntityName}</h2>
            )}
            {displayEntitySubText && (
              <p className="mt-1 text-[11px] font-medium text-fg-dim truncate">
                {displayEntitySubText}
              </p>
            )}
          </div>
        </div>
      </div>

      {displayWarningPoints && displayWarningPoints.length > 0 && (
        <div className="border-s-2 border-red-500 ps-4 py-1 mb-6">
          <div className="flex items-center gap-2 text-red-500 mb-3">
            <AlertTriangle size={14} />
            <span className="text-xs font-bold uppercase tracking-wider">{t('beforeContinue')}</span>
          </div>
          <ul className="space-y-2">
            {displayWarningPoints.map((point, i) => (
              <li key={i} className="flex items-start gap-2.5 text-xs text-fg-muted">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-red-500" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {requireConfirmText && (
        <div className="pt-6 border-t border-foreground/[0.06]">
          <label className="block text-[11px] font-medium uppercase tracking-[0.08em] text-fg-muted mb-2">
            {t.rich('typeToConfirm', {
              name: displayEntityName.toUpperCase(),
              confirm: (chunks) => <span className="text-foreground font-semibold">{chunks}</span>,
            })}
          </label>
          <div className="flex overflow-hidden rounded-lg border border-line-subtle bg-surface-4 focus-within:border-red-500 transition-colors">
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={displayEntityName.toUpperCase()}
              className="min-w-0 flex-1 bg-transparent px-3.5 py-3 text-sm text-foreground outline-none placeholder:text-fg-subtle font-mono"
            />
          </div>
        </div>
      )}
    </Drawer>
  );
}
