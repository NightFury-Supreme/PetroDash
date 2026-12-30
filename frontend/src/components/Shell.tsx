"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "@/i18n/routing";
import Sidebar from "./Sidebar";
import Footer from "./Footer";
import Topbar from "./Topbar";
import { HeaderAd, FooterAd, MobileAd, AdBlockerScreen, AdConsentBanner, hasAdBlocker, clearAdBlockerCache, getCachedAdBlockerResult, isAdSenseConfigured, useAdConsent } from "@/components/ads";
import { useAppConfig } from "@/hooks/useAppConfig";

export default function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { config } = useAppConfig();
  const settings = config.ads;
  const consent = useAdConsent();
  const adsLoaded = Boolean(settings);
  const adsEnabled = Boolean(settings && isAdSenseConfigured(settings));
  const adsActive = adsEnabled && consent === "accepted";
  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null);
  const mobileOpen = mobileMenuPath === pathname;
  const [showBlockerScreen, setShowBlockerScreen] = useState<boolean>(() => {
    return Boolean(adsActive && getCachedAdBlockerResult() === true);
  });

  useEffect(() => {
    const handleStorageChange = () => {
      const collapsed = localStorage.getItem("sidebar_collapsed") === "true";
      document.documentElement.style.setProperty("--sidebar-width", collapsed ? "5rem" : "16rem");
    };

    handleStorageChange();

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("sidebar-toggle", handleStorageChange);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("sidebar-toggle", handleStorageChange);
    };
  }, []);

  useEffect(() => {
    if (!adsActive) {
      return;
    }

    let active = true;

    hasAdBlocker().then((blocked) => {
      if (!active) return;
      setShowBlockerScreen(blocked);
    });

    const handleDetected = () => {
      if (adsLoaded && !adsActive) return;
      setShowBlockerScreen(true);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        clearAdBlockerCache();
        hasAdBlocker().then((blocked) => {
          if (!active) return;
          setShowBlockerScreen(blocked);
        });
      }
    };

    window.addEventListener("adblocker:detected", handleDetected);
    window.addEventListener("adblocker:open", handleDetected);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;
      window.removeEventListener("adblocker:detected", handleDetected);
      window.removeEventListener("adblocker:open", handleDetected);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [adsActive, adsLoaded]);

  if (showBlockerScreen && adsActive) {
    return (
      <>
        <AdBlockerScreen />
        <AdConsentBanner />
      </>
    );
  }

  const isTicketChat = (pathname.startsWith("/tickets/") && pathname !== "/tickets") || Boolean(pathname.match(/^\/admin\/tickets\/.+/));

  return (
    <div className="flex min-h-screen bg-background">
      <div
        className={`fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] transition-opacity duration-200 ease-out motion-reduce:transition-none md:hidden ${
          mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        aria-hidden="true"
        onClick={() => setMobileMenuPath(null)}
      />
      <Sidebar
        isMobileOpen={mobileOpen}
        onMobileClose={() => setMobileMenuPath(null)}
      />
      <div className="flex-1 min-w-0 flex flex-col transition-[margin] duration-200 ease-out motion-reduce:transition-none md:ms-[var(--sidebar-width,16rem)]">
        <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 flex flex-col outline-none">
          <Topbar
            onMenuClick={() => setMobileMenuPath(pathname)}
            isMenuOpen={mobileOpen}
          />
          <HeaderAd />
          <MobileAd />
          {children}
        </main>
        {!isTicketChat && (
          <>
            <FooterAd />
            <Footer />
          </>
        )}
      </div>
      <AdConsentBanner />
    </div>
  );
}
