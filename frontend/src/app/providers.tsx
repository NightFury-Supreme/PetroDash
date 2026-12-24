"use client";
import React from "react";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { TopProgressBar } from "@/components/ui";
import { ThemeProvider } from "@/components/theme";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <TopProgressBar />
        {children}
      </ToastProvider>
    </ThemeProvider>
  );
}
