"use client";
import React from "react";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { TopProgressBar } from "@/components/ui";
import { ThemeProvider } from "@/components/theme";
import { ServerUploadProvider } from "@/components/server/manage/ServerUploadProvider";
import { AppConfigProvider } from "@/components/config/AppConfigProvider";
import type { AppConfig } from "@/utils/configTypes";

export default function Providers({
  initialConfig = null,
  children,
}: {
  initialConfig?: AppConfig | null;
  children: React.ReactNode;
}) {
  return (
    <AppConfigProvider initialConfig={initialConfig}>
      <ThemeProvider>
        <ToastProvider>
          <ServerUploadProvider>
            <TopProgressBar />
            {children}
          </ServerUploadProvider>
        </ToastProvider>
      </ThemeProvider>
    </AppConfigProvider>
  );
}
