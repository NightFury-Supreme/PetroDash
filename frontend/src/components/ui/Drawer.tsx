"use client";

import { useCallback, useEffect, useRef, useState, ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useIsClient } from "@/hooks/useIsClient";

const openDrawerStack: symbol[] = [];

interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  icon?: ReactNode;
  headerExtra?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  zIndex?: string;
  closeOnEscape?: boolean;
  panelClassName?: string;
  bodyClassName?: string;
}

export function Drawer({
  isOpen,
  onClose,
  title,
  subtitle,
  headerExtra,
  footer,
  children,
  zIndex,
  closeOnEscape = true,
  panelClassName,
  bodyClassName,
}: DrawerProps) {
  const tCommon = useTranslations("Common");
  const [mounted, setMounted] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const portalReady = useIsClient();
  const idRef = useRef<symbol>(Symbol("drawer"));
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCloseRef = useRef(onClose);
  const closeOnEscapeRef = useRef(closeOnEscape);

  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setIsClosing(false);
    } else if (mounted) {
      setIsClosing(true);
    }
  }

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    closeOnEscapeRef.current = closeOnEscape;
  }, [closeOnEscape]);

  useEffect(() => {
    if (isOpen) {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      const t = setTimeout(() => setMounted(true), 30);
      return () => clearTimeout(t);
    }
    if (mounted) {
      const t = setTimeout(() => {
        setMounted(false);
      }, 300);
      return () => clearTimeout(t);
    }
  }, [isOpen, mounted]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  const handleClose = useCallback(() => {
    if (closeTimerRef.current) return;
    setIsClosing(true);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setMounted(false);
      onCloseRef.current();
    }, 300);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const token = idRef.current;
    openDrawerStack.push(token);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || !closeOnEscapeRef.current) return;
      if (openDrawerStack[openDrawerStack.length - 1] !== token) return;
      e.preventDefault();
      e.stopPropagation();
      handleClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      const idx = openDrawerStack.lastIndexOf(token);
      if (idx !== -1) openDrawerStack.splice(idx, 1);
    };
  }, [isOpen, handleClose]);

  if (!portalReady || (!isOpen && !mounted)) return null;

  const showDrawer = mounted && !isClosing;

  return createPortal(
    <div className={`fixed inset-0 ${zIndex || "z-[100]"} flex justify-end overflow-hidden font-sans`}>
      <div
        onClick={handleClose}
        className={`absolute inset-0 bg-black/40 dark:bg-black/70 transition-opacity duration-300 ${
          showDrawer ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <div
        role="dialog"
        aria-modal="true"
        className={`relative flex h-full w-full ${panelClassName || "max-w-[min(36rem,100%)]"} min-w-0 flex-col overflow-x-hidden border-s border-foreground/5 bg-background transition-all duration-300 ease-out will-change-transform transform-gpu ${
          showDrawer ? "translate-x-0" : "ltr:translate-x-full rtl:-translate-x-full"
        }`}
      >
        <div className="flex min-w-0 items-start justify-between gap-4 bg-background px-6 py-6 sm:px-8 relative z-10 shrink-0">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-xl font-semibold text-[#FF5722] tracking-tight break-words">{title}</h1>
                {headerExtra}
              </div>
              {subtitle && <div className="mt-0.5 text-sm text-fg-dim break-words">{subtitle}</div>}
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={tCommon("close")}
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-line text-fg-dim transition-colors hover:border-line-card hover:text-fg-secondary hover:bg-surface-4 bg-transparent"
          >
            <X size={16} />
          </button>
        </div>

        <div className={`min-w-0 flex-1 ${bodyClassName || "overflow-y-auto overflow-x-hidden px-6 py-7 sm:px-8"}`}>
          {children}
        </div>

        {footer && (
          <div className="min-w-0 shrink-0 border-t border-foreground/5 bg-background px-6 py-5 sm:px-8">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
