"use client";

import { useRef, useState, useEffect } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { GiftRedeemSection, GiftCodesSection, GiftCreateDrawer } from "@/components/gift";
import { GiftSkeleton } from "@/components/Skeleton";

export default function GiftCodesPage() {
  const t = useTranslations("Gift");
  const [mounted, setMounted] = useState(false);
  const [initialCodesLoaded, setInitialCodesLoaded] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const refreshCodesRef = useRef<((options?: { force?: boolean }) => void) | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleCreated = () => {
    setDrawerOpen(false);
    refreshCodesRef.current?.({ force: true });
  };

  const showSkeleton = !mounted || !initialCodesLoaded;

  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen">
      {showSkeleton && <GiftSkeleton />}

      <div className={`flex flex-col h-full space-y-6 ${showSkeleton ? 'hidden' : ''}`}>

        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight">
              {t("title")} <span className="text-[#FF5722]">{t("titleHighlight")}</span>
            </h1>
            <p className="text-fg-dim mt-1 text-sm">
              {t("subtitle")}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={() => setDrawerOpen(true)}
              className="flex items-center gap-2 bg-[#FF5722] text-white hover:bg-[#ff6939] px-3 py-1.5 rounded-md text-xs font-medium transition-colors"
            >
              <Plus size={12} />
              {t("createCode")}
            </button>
          </div>
        </div>

        <GiftRedeemSection />

        <GiftCodesSection
          onRefreshRef={(fn) => { refreshCodesRef.current = fn; }}
          onInitialLoad={() => setInitialCodesLoaded(true)}
        />

        <p className="mt-3 text-xs text-fg-faint">
          {t("footerNote")}
        </p>

      </div>

      <GiftCreateDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onCreated={handleCreated}
      />
    </div>
  );
}
