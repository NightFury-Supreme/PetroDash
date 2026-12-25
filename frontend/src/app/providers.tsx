"use client";
import React from "react";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { TopProgressBar } from "@/components/ui";
import { ThemeProvider } from "@/components/theme";
import { ServerUploadProvider } from "@/components/server/manage/ServerUploadProvider";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <ServerUploadProvider>
          <TopProgressBar />
          {children}
        </ServerUploadProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
