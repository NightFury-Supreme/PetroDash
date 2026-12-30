"use client";

import { useEffect, useState, useCallback, useMemo, useSyncExternalStore } from "react";
import { fetchWithRetry } from "@/utils/fetchWithRetry";
import { clearAllClientCaches } from "@/utils/clientCaches";
import {
  type UserProfileData,
  AuthError,
  getCachedUserSync,
  fetchCurrentUser,
  subscribeUser,
} from "@/utils/userCache";
import {
  type BrandingInfo,
  DEFAULT_CONFIG,
  fetchBrandingData,
  getCachedAppConfigIfLoaded,
  getCachedAppConfigInMemory,
  shouldFetchAppConfig,
  subscribeAppConfig,
} from "@/utils/configCache";
import { useInitialAppConfig } from "@/components/config/AppConfigProvider";

export interface SidebarUser {
  username?: string;
  email?: string;
  role?: string;
  coins?: number;
  hasActivePlans?: boolean;
  profilePicture?: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  emailVerified?: boolean;
}

export interface SidebarBrand {
  name: string;
  icon: string;
  earnEnabled: boolean;
}

function mapToSidebarUser(u: UserProfileData | null): SidebarUser | null {
  if (!u) return null;
  return {
    username: u.username,
    email: u.email,
    role: u.role,
    coins: u.coins,
    hasActivePlans: Boolean(u.hasActivePlans),
    profilePicture: u.profilePicture,
    firstName: u.firstName,
    lastName: u.lastName,
    name: [u.firstName, u.lastName].filter(Boolean).join(" ") || u.username,
    emailVerified: Boolean(u.emailVerified),
  };
}

function mapToSidebarBrand(b: BrandingInfo): SidebarBrand {
  return {
    name: b.siteName || "PteroDash",
    icon: b.siteIcon || "",
    earnEnabled: Boolean(b.earnEnabled),
  };
}

const getCachedUserServerSnapshot = (): UserProfileData | null => null;

export function useSidebarUser() {
  const initialConfig = useInitialAppConfig();
  const fallbackConfig = initialConfig ?? DEFAULT_CONFIG;
  const cachedUser = useSyncExternalStore(subscribeUser, getCachedUserSync, getCachedUserServerSnapshot);
  const appConfig = useSyncExternalStore(
    subscribeAppConfig,
    () => (initialConfig !== null ? getCachedAppConfigInMemory() : getCachedAppConfigIfLoaded()) ?? fallbackConfig,
    () => fallbackConfig
  );
  const [authCleared, setAuthCleared] = useState<boolean>(false);
  const [settled, setSettled] = useState<boolean>(false);

  const user = useMemo(() => (authCleared ? null : mapToSidebarUser(cachedUser)), [authCleared, cachedUser]);
  const brand = useMemo(
    () =>
      mapToSidebarBrand({
        siteName: appConfig.branding.siteName,
        siteIcon: appConfig.branding.siteIcon,
        currency: appConfig.localization.currency,
        earnEnabled: appConfig.earn.enabled,
        emailVerification: appConfig.auth.emailVerification,
      }),
    [appConfig]
  );
  const loading = !cachedUser && !authCleared && !settled;

  const refreshUser = useCallback(async (force = false) => {
    try {
      const data = await fetchCurrentUser({ force });
      setAuthCleared(data === null);
    } catch (err) {
      if (err instanceof AuthError && (err.status === 401 || err.status === 403 || err.status === 404)) {
        setAuthCleared(true);
      }
    } finally {
      setSettled(true);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
      if (token) {
        await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ""}/api/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch (err) {
      console.warn("Logout request failed:", err);
    } finally {
      if (typeof window !== "undefined") {
        try {
          localStorage.removeItem("auth_token");
        } catch (err) {
          console.warn("Failed to remove auth token on logout:", err);
        }
      }
      clearAllClientCaches();
      setAuthCleared(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unsubUser = subscribeUser((u) => {
      if (!active) return;
      if (u) setAuthCleared(false);
      setSettled(true);
    });

    fetchCurrentUser({ force: false })
      .then((data) => {
        if (active) setAuthCleared(data === null);
      })
      .catch((err) => {
        if (active && err instanceof AuthError && (err.status === 401 || err.status === 403 || err.status === 404)) {
          setAuthCleared(true);
        }
      })
      .finally(() => {
        if (active) setSettled(true);
      });

    if (shouldFetchAppConfig(initialConfig !== null)) {
      void fetchBrandingData();
    }

    const handleFocus = () => {
      void refreshUser(false);
    };

    window.addEventListener("focus", handleFocus);
    return () => {
      active = false;
      unsubUser();
      window.removeEventListener("focus", handleFocus);
    };
  }, [initialConfig, refreshUser]);

  return { user, loading, brand, refreshUser, logout };
}
