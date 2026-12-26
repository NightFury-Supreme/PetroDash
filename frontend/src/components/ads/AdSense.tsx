"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import type { AdSenseProps, AdSenseSettings } from "./adTypes";
import {
  validatePublisherId,
  sanitizeAdSlot,
  hasAdBlocker,
  notifyAdBlockerDetected,
  useIntersectionObserver,
  isAdSenseConfigured,
} from "./adUtils";
import { useAppConfig } from "@/hooks/useAppConfig";
import {
  useAdSensePerformance,
  useAdBlockerDetection,
  useAdSenseAnalytics,
} from "./useAdSenseHooks";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

export type { AdSenseProps, AdSenseSettings };
export { isAdSenseConfigured };
export { useAdSensePerformance, useAdBlockerDetection, useAdSenseAnalytics };
export { HeaderAd, SidebarAd, FooterAd, ContentAd, MobileAd } from "./AdPlacements";

let scriptPromise: Promise<void> | null = null;
let scriptLoaded = false;

const intersectionOptions = { threshold: 0.1 };

export function AdSense({
  publisherId: propPublisherId,
  adSlot: propAdSlot,
  adFormat = "auto",
  adStyle = { display: "block" },
  className = "",
  position = "content",
  lazyLoad = true,
  respectUserPrivacy = true,
}: AdSenseProps) {
  const { config } = useAppConfig();
  const settings = config.ads;
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [adBlockerDetected, setAdBlockerDetected] = useState(false);
  const adRef = useRef<HTMLDivElement>(null);
  const checkTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const isIntersecting = useIntersectionObserver(adRef as React.RefObject<HTMLElement>, intersectionOptions);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (checkTimerRef.current !== null) {
        window.clearTimeout(checkTimerRef.current);
        checkTimerRef.current = null;
      }
    };
  }, []);

  const loadAdSenseScript = useCallback(async (pubId: string) => {
    if (!validatePublisherId(pubId)) {
      throw new Error("Invalid publisher ID format");
    }
    if (scriptLoaded) return;
    if (scriptPromise) return scriptPromise;

    scriptPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(pubId)}`;
      script.crossOrigin = "anonymous";
      script.onload = () => {
        scriptLoaded = true;
        scriptPromise = null;
        resolve();
      };
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error("Failed to load AdSense script"));
      };
      document.head.appendChild(script);
    });

    return scriptPromise;
  }, []);

  const slotKey = position as keyof AdSenseSettings["adSlots"];
  const actualPublisherId = propPublisherId || settings?.publisherId;
  const actualAdSlot = propAdSlot
    ? sanitizeAdSlot(propAdSlot)
    : (settings?.adSlots?.[slotKey] ? sanitizeAdSlot(settings.adSlots[slotKey]) : "");
  const shouldShow = Boolean(
    actualPublisherId &&
    validatePublisherId(actualPublisherId) &&
    !(settings && !settings.enabled && !propPublisherId) &&
    actualAdSlot
  );

  useEffect(() => {
    if (!shouldShow || isLoaded || hasError || adBlockerDetected) return;
    if (lazyLoad && !isIntersecting) return;
    if (!actualPublisherId || !actualAdSlot) return;

    let cancelled = false;

    const run = async () => {
      try {
        if (respectUserPrivacy) {
          const blocked = await hasAdBlocker();
          if (cancelled || !mountedRef.current) return;
          if (blocked) {
            setAdBlockerDetected(true);
            return;
          }
        }

        await loadAdSenseScript(actualPublisherId);
        if (cancelled || !mountedRef.current) return;

        const insEl = adRef.current?.querySelector("ins.adsbygoogle");
        if (insEl && (insEl.getAttribute("data-adsbygoogle-status") === "done" || insEl.childElementCount > 0)) {
          setIsLoaded(true);
          return;
        }

        if (window.adsbygoogle) {
          try {
            (window.adsbygoogle = window.adsbygoogle || []).push({});
          } catch (err) {
            console.warn("AdSense push failed:", err);
            if (!cancelled && mountedRef.current) setHasError(true);
            return;
          }

          if (checkTimerRef.current !== null) {
            window.clearTimeout(checkTimerRef.current);
          }
          checkTimerRef.current = window.setTimeout(() => {
            checkTimerRef.current = null;
            if (cancelled || !mountedRef.current) return;
            const el = adRef.current?.querySelector("ins.adsbygoogle");
            if (el) {
              const computed = window.getComputedStyle(el);
              const htmlEl = el as HTMLElement;
              const isHidden = computed.display === "none" || computed.visibility === "hidden" || htmlEl.offsetHeight === 0;

              if (isHidden) {
                setAdBlockerDetected(true);
                notifyAdBlockerDetected();
              } else {
                setIsLoaded(true);
              }
            }
          }, 1200);
        } else {
          setHasError(true);
        }
      } catch (err) {
        if (cancelled || !mountedRef.current) return;
        if (respectUserPrivacy) {
          setAdBlockerDetected(true);
          notifyAdBlockerDetected();
        } else {
          console.warn("AdSense initialization failed:", err);
          setHasError(true);
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [shouldShow, actualPublisherId, actualAdSlot, isIntersecting, isLoaded, hasError, adBlockerDetected, lazyLoad, respectUserPrivacy, loadAdSenseScript]);

  if (adBlockerDetected || !shouldShow || hasError || !actualPublisherId || !actualAdSlot) {
    return null;
  }

  return (
    <div
      ref={adRef}
      className={`adsense-container ${className}`}
      style={adStyle}
      data-ad-position={position}
      data-ad-loaded={isLoaded}
    >
      <ins
        className="adsbygoogle"
        style={{
          display: "block",
          minHeight: adStyle.minHeight || adStyle.height || "90px",
        }}
        data-ad-client={actualPublisherId}
        data-ad-slot={actualAdSlot}
        data-ad-format={adFormat}
        data-full-width-responsive="true"
        data-ad-status="unfilled"
        data-ad-type={
          settings?.adTypes
            ? Object.keys(settings.adTypes)
              .filter((key) => settings.adTypes![key as keyof typeof settings.adTypes])
              .join(",")
            : "display"
        }
      />
    </div>
  );
}
