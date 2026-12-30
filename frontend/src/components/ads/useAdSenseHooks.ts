"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { hasAdBlocker } from "./adUtils";
import { getAdConsent } from "./adConsent";
import { fetchAppConfig } from "@/utils/configCache";

export function invalidateAdSenseSettings() {
  fetchAppConfig(true).catch((err) => {
    console.warn('Failed to refresh AdSense config:', err);
  });
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("adsense:refresh"));
  }
}

export function useAdSensePerformance() {
  const [metrics, setMetrics] = useState({
    loadTime: 0,
    errorCount: 0,
    successCount: 0,
  });

  const recordLoadTime = useCallback((startTime: number) => {
    const loadTime = Date.now() - startTime;
    setMetrics(prev => ({ ...prev, loadTime }));
  }, []);

  const recordError = useCallback(() => {
    setMetrics(prev => ({ ...prev, errorCount: prev.errorCount + 1 }));
  }, []);

  const recordSuccess = useCallback(() => {
    setMetrics(prev => ({ ...prev, successCount: prev.successCount + 1 }));
  }, []);

  return { metrics, recordLoadTime, recordError, recordSuccess };
}

export function useAdBlockerDetection() {
  const [isAdBlockerActive, setIsAdBlockerActive] = useState<boolean | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const checkingRef = useRef(false);

  const checkAdBlocker = useCallback(async () => {
    if (checkingRef.current) return;
    if (getAdConsent() !== "accepted") {
      setIsAdBlockerActive(false);
      return;
    }

    checkingRef.current = true;
    setIsChecking(true);
    try {
      const blocked = await hasAdBlocker();
      setIsAdBlockerActive(blocked);
    } catch {
      setIsAdBlockerActive(null);
    } finally {
      checkingRef.current = false;
      setIsChecking(false);
    }
  }, []);

  useEffect(() => {
    if (getAdConsent() !== "accepted") {
      return;
    }
    let active = true;
    checkingRef.current = true;
    hasAdBlocker()
      .then((blocked) => {
        if (active) setIsAdBlockerActive(blocked);
      })
      .catch(() => {
        if (active) setIsAdBlockerActive(null);
      })
      .finally(() => {
        checkingRef.current = false;
        if (active) setIsChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { isAdBlockerActive, isChecking, checkAdBlocker };
}

export function useAdSenseAnalytics() {
  const [baseAnalytics, setBaseAnalytics] = useState({
    impressions: 0,
    clicks: 0,
    revenue: 0,
  });

  const trackImpression = useCallback(() => {
    setBaseAnalytics(prev => ({ ...prev, impressions: prev.impressions + 1 }));
  }, []);

  const trackClick = useCallback(() => {
    setBaseAnalytics(prev => ({ ...prev, clicks: prev.clicks + 1 }));
  }, []);

  const updateRevenue = useCallback((amount: number) => {
    setBaseAnalytics(prev => ({ ...prev, revenue: prev.revenue + amount }));
  }, []);

  const analytics = useMemo(
    () => ({
      ...baseAnalytics,
      ctr: baseAnalytics.impressions > 0 ? (baseAnalytics.clicks / baseAnalytics.impressions) * 100 : 0,
    }),
    [baseAnalytics]
  );

  return { analytics, trackImpression, trackClick, updateRevenue };
}
