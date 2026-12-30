"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/routing";

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    let token: string | null = null;
    try {
      token = localStorage.getItem("auth_token");
    } catch (err) {
      console.warn("Failed to read auth token:", err);
    }
    router.replace(token ? "/dashboard" : "/login");
  }, [router]);

  return null;
}
