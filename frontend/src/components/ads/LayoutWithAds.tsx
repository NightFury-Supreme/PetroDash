"use client";

import { usePathname } from "@/i18n/routing";
import Shell from "@/components/Shell";
import { isAuthPath, isShellPath } from "@/hooks/auth/authGuard.utils";

interface LayoutWithAdsProps {
  children: React.ReactNode;
}

export default function LayoutWithAds({ children }: LayoutWithAdsProps) {
  const pathname = usePathname() || "";

  if (isAuthPath(pathname)) {
    return <>{children}</>;
  }

  if (isShellPath(pathname)) {
    return <Shell>{children}</Shell>;
  }

  return <>{children}</>;
}
