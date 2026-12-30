"use client";

import { useCallback, useEffect, useId, useRef, useState, ReactNode, TransitionEvent } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useIsClient } from "@/hooks/useIsClient";
import { useDrawerFocus } from "./useDrawerFocus";

const CLOSE_FALLBACK_MS = 240;

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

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
  const titleId = useId();
  const [rendered, setRendered] = useState(isOpen);
  const [visible, setVisible] = useState(false);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const portalReady = useIsClient();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const openRafOuterRef = useRef<number | null>(null);
  const openRafInnerRef = useRef<number | null>(null);
  const closingBySelfRef = useRef(false);
  const visibleRef = useRef(false);
  const onCloseRef = useRef(onClose);

  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setRendered(true);
    } else if (rendered) {
      setVisible(false);
    }
  }

  useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const clearOpenFrames = useCallback(() => {
    if (openRafOuterRef.current !== null) {
      window.cancelAnimationFrame(openRafOuterRef.current);
      openRafOuterRef.current = null;
    }
    if (openRafInnerRef.current !== null) {
      window.cancelAnimationFrame(openRafInnerRef.current);
      openRafInnerRef.current = null;
    }
  }, []);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const finishClose = useCallback(() => {
    const notifyParent = closingBySelfRef.current;
    clearCloseTimer();
    closingBySelfRef.current = false;
    setRendered(false);
    setVisible(false);
    if (notifyParent) {
      onCloseRef.current();
    }
  }, [clearCloseTimer]);

  const handleClose = useCallback(() => {
    if (closingBySelfRef.current) return;
    clearOpenFrames();
    if (prefersReducedMotion() || !visibleRef.current) {
      setRendered(false);
      setVisible(false);
      onCloseRef.current();
      return;
    }
    closingBySelfRef.current = true;
    setVisible(false);
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(finishClose, CLOSE_FALLBACK_MS);
  }, [clearCloseTimer, clearOpenFrames, finishClose]);

  const handleTransitionEnd = useCallback(
    (e: TransitionEvent<HTMLDivElement>) => {
      if (e.target !== dialogRef.current) return;
      if (e.propertyName !== "transform" && e.propertyName !== "translate") return;
      if (closingBySelfRef.current || !isOpen) {
        finishClose();
      }
    },
    [finishClose, isOpen]
  );

  useEffect(() => {
    if (isOpen) {
      closingBySelfRef.current = false;
      clearCloseTimer();
      clearOpenFrames();
      openRafOuterRef.current = window.requestAnimationFrame(() => {
        openRafOuterRef.current = null;
        openRafInnerRef.current = window.requestAnimationFrame(() => {
          openRafInnerRef.current = null;
          setVisible(true);
        });
      });
      return clearOpenFrames;
    }
    if (rendered) {
      clearOpenFrames();
      clearCloseTimer();
      closeTimerRef.current = window.setTimeout(
        finishClose,
        prefersReducedMotion() ? 0 : CLOSE_FALLBACK_MS
      );
      return clearCloseTimer;
    }
  }, [isOpen, rendered, clearCloseTimer, clearOpenFrames, finishClose]);

  useEffect(() => {
    return () => {
      clearOpenFrames();
      clearCloseTimer();
    };
  }, [clearCloseTimer, clearOpenFrames]);

  useDrawerFocus({
    isOpen,
    dialogRef,
    closeOnEscape,
    onRequestClose: handleClose,
  });

  if (!portalReady || (!isOpen && !rendered)) return null;

  const backdropTransition = visible ? "duration-[220ms] ease-out" : "duration-[180ms] ease-in";
  const panelTransition = visible
    ? "duration-[260ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
    : "duration-[200ms] ease-[cubic-bezier(0.4,0,1,1)]";

  return createPortal(
    <div className={`fixed inset-0 ${zIndex || "z-[100]"} flex justify-end overflow-hidden font-sans`}>
      <div
        aria-hidden="true"
        onClick={handleClose}
        className={`absolute inset-0 bg-black/40 dark:bg-black/70 transition-opacity will-change-[opacity] motion-reduce:transition-none ${backdropTransition} ${
          visible ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onTransitionEnd={handleTransitionEnd}
        className={`relative flex h-full w-full ${panelClassName || "max-w-[min(36rem,100%)]"} min-w-0 flex-col overflow-x-hidden border-s border-foreground/5 bg-background outline-none transition-[transform,translate] will-change-transform transform-gpu motion-reduce:transition-none ${panelTransition} ${
          visible ? "translate-x-0" : "ltr:translate-x-full rtl:-translate-x-full"
        }`}
      >
        <div className="flex min-w-0 items-start justify-between gap-3 sm:gap-4 bg-background px-4 py-4 sm:px-8 sm:py-6 relative z-10 shrink-0">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 id={titleId} className="text-xl font-semibold text-[#FF5722] tracking-tight break-words">{title}</h2>
                {headerExtra}
              </div>
              {subtitle && <div className="mt-0.5 text-sm text-fg-dim break-words">{subtitle}</div>}
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={tCommon("close")}
            className="flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-8 sm:w-8 flex-shrink-0 items-center justify-center rounded-lg border border-line text-fg-dim transition-colors hover:border-line-card hover:text-fg-secondary hover:bg-surface-4 bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722]"
          >
            <X size={16} />
          </button>
        </div>

        <div className={`min-w-0 flex-1 ${bodyClassName || "overflow-y-auto overflow-x-hidden px-4 py-5 sm:px-8 sm:py-7"}`}>
          {children}
        </div>

        {footer && (
          <div className="min-w-0 shrink-0 border-t border-foreground/5 bg-background px-4 py-4 sm:px-8 sm:py-5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
