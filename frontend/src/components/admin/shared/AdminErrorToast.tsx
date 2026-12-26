"use client";

import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/ToastProvider";

interface AdminErrorToastProps {
  error: string | null;
}

export function AdminErrorToast({ error }: AdminErrorToastProps) {
  const { showError } = useToast();
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (!error) {
      last.current = null;
      return;
    }
    if (last.current === error) return;
    last.current = error;
    showError(error);
  }, [error, showError]);

  return null;
}
