"use client";

import { RefObject, useEffect, useRef } from "react";

const openDrawerStack: symbol[] = [];
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getVisibleFocusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el === document.activeElement) return true;
    if (el.getClientRects().length === 0) return false;
    return window.getComputedStyle(el).visibility !== "hidden";
  });
}

interface UseDrawerFocusOptions {
  isOpen: boolean;
  dialogRef: RefObject<HTMLDivElement | null>;
  closeOnEscape: boolean;
  onRequestClose: () => void;
}

export function useDrawerFocus({
  isOpen,
  dialogRef,
  closeOnEscape,
  onRequestClose,
}: UseDrawerFocusOptions) {
  const idRef = useRef<symbol>(Symbol("drawer"));
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const closeOnEscapeRef = useRef(closeOnEscape);
  const onRequestCloseRef = useRef(onRequestClose);

  useEffect(() => {
    closeOnEscapeRef.current = closeOnEscape;
  }, [closeOnEscape]);

  useEffect(() => {
    onRequestCloseRef.current = onRequestClose;
  }, [onRequestClose]);

  useEffect(() => {
    if (!isOpen) return;
    const token = idRef.current;
    openDrawerStack.push(token);
    previouslyFocusedRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusRaf = window.requestAnimationFrame(() => {
      const dialog = dialogRef.current;
      if (!dialog || openDrawerStack[openDrawerStack.length - 1] !== token) return;
      if (!dialog.contains(document.activeElement)) {
        const focusables = getVisibleFocusables(dialog);
        if (focusables.length > 0) focusables[0].focus({ preventScroll: true });
        else dialog.focus({ preventScroll: true });
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (openDrawerStack[openDrawerStack.length - 1] !== token) return;

      if (e.key === "Escape") {
        if (e.defaultPrevented || !closeOnEscapeRef.current) return;
        e.preventDefault();
        e.stopPropagation();
        onRequestCloseRef.current();
        return;
      }

      if (e.key === "Tab") {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusables = getVisibleFocusables(dialog);
        if (focusables.length === 0) {
          e.preventDefault();
          dialog.focus({ preventScroll: true });
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey) {
          if (!active || active === first || !dialog.contains(active)) {
            e.preventDefault();
            last.focus({ preventScroll: true });
          }
        } else if (!active || active === last || !dialog.contains(active)) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusRaf);
      window.removeEventListener("keydown", handleKeyDown);
      const idx = openDrawerStack.lastIndexOf(token);
      if (idx !== -1) openDrawerStack.splice(idx, 1);
      const previous = previouslyFocusedRef.current;
      previouslyFocusedRef.current = null;
      if (previous && previous.isConnected) {
        window.requestAnimationFrame(() => previous.focus({ preventScroll: true }));
      }
    };
  }, [isOpen, dialogRef]);
}
