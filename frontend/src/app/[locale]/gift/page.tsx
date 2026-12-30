"use client";

import { useRef, useState } from "react";
import { useIsClient } from "@/hooks/useIsClient";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { GiftRedeemSection, GiftCodesSection, GiftCreateDrawer } from "@/components/gift";
import { GiftSkeleton } from "@/components/Skeleton";

export default function GiftCodesPage() {
  const t = useTranslations("Gift");
  const mounted = useIsClient();
  const [initialCodesLoaded, setInitialCodesLoaded] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const refreshCodesRef = useRef<((options?: { force?: boolean }) => void) | null>(null);

  const handleCreated = () => {
    setDrawerOpen(false);
    refreshCodesRef.current?.({ force: true });
  };

  const showSkeleton = !mounted || !initialCodesLoaded;

  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen">
      {showSkeleton && <GiftSkeleton />}

      <div className={`flex flex-col h-full space-y-6 ${showSkeleton ? 'hidden' : ''}`}>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-foreground tracking-tight">
              {t("title")} <span className="text-[#FF5722]">{t("titleHighlight")}</span>
            </h1>
            <p className="mt-1 text-sm text-fg-dim">
              {t("subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex h-8 shrink-0 self-start sm:self-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-[#FF5722] px-3 text-xs font-medium text-white transition-colors hover:bg-[#ff6939]"
          >
            <Plus size={12} />
            {t("createCode")}
          </button>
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
