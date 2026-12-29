"use client";

import { useEffect, useMemo, useRef, useState, Suspense, useCallback } from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "@/i18n/routing";
import { useToast } from "@/components/ui/ToastProvider";
import { useEarn } from "@/hooks/earn";
import { EarnHeader, EarnList } from "@/components/earn";
import { EarnSkeleton } from "@/components/skeletons/earn/EarnSkeleton";
import { ErrorState, DashboardButton, ErrorDescription } from "@/components/ui/ErrorState";
import { getSafeHttpUrl } from "@/utils/safeUrl";
import { Coins, RefreshCw } from "lucide-react";

const NOT_READY_CODES = new Set([
  "ERR_EARN_NOT_READY",
  "ERR_EARN_NOT_CLAIMABLE",
  "ERR_EARN_WAIT_REQUIRED",
]);

function EarnContent() {
  const t = useTranslations("Earn");
  const tErrorBackend = useTranslations("BackendErrors");
  const { showSuccess, showError } = useToast();
  const searchParams = useSearchParams();
  const lvSid = searchParams.get("lvSid");
  const lvHash = searchParams.get("hash");
  const didAuto = useRef(false);
  const didAutoClaim = useRef(false);

  const { data, loading, error, refresh, start, claim, claimDiscord, linkDiscord, starting, claiming, linkingDiscord } = useEarn();
  const [pendingLvSid, setPendingLvSid] = useState<string | null>(null);
  const didHandleDiscordParam = useRef(false);

  const showLinkvertise = Boolean(data?.config?.linkvertise?.enabled);
  const showDiscord = Boolean((data?.config?.discordServers || []).some((s) => s.enabled));
  const canShow = useMemo(() => showLinkvertise || showDiscord, [showLinkvertise, showDiscord]);

  const translateError = useCallback((err: unknown, fallbackKey = "failedToClaim") => {
    const rawMsg = err instanceof Error ? err.message : String(err || "");
    if (tErrorBackend.has(rawMsg)) {
      return tErrorBackend(rawMsg);
    }
    return t(fallbackKey);
  }, [t, tErrorBackend]);

  useEffect(() => {
    if (!lvSid) return;
    void refresh();
  }, [lvSid, refresh]);

  const discordLinkedParam = searchParams.get("discordLinked");
  const discordErrParam = searchParams.get("error");

  useEffect(() => {
    if (didHandleDiscordParam.current) return;
    if (discordLinkedParam === "1") {
      didHandleDiscordParam.current = true;
      showSuccess(t("discordLinkedSuccess"));
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("discordLinked");
      cleanUrl.searchParams.delete("linked");
      window.history.replaceState({}, "", cleanUrl.toString());
      void refresh({ force: true });
      return;
    }
    if (discordErrParam) {
      didHandleDiscordParam.current = true;
      const msg = tErrorBackend.has(discordErrParam) ? tErrorBackend(discordErrParam) : t("discordLinkFailed");
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("error");
      window.history.replaceState({}, "", cleanUrl.toString());
      showError(msg);
    }
  }, [discordLinkedParam, discordErrParam, refresh, showSuccess, showError, t, tErrorBackend]);

  const statusSessionId = data?.status?.linkvertise?.sessionId ?? null;

  useEffect(() => {
    const sid = lvSid || statusSessionId;
    const hash = lvHash;
    if (!sid || !hash) return;
    if (didAuto.current) return;

    didAuto.current = true;
    (async () => {
      try {
        const r = await claim("linkvertise", sid, { hash });
        didAutoClaim.current = true;
        setPendingLvSid(null);
        showSuccess(t("earnedSuccess", { coins: r.rewardCoins }));
      } catch (e: unknown) {
        const code = e instanceof Error ? e.message : String(e || "");
        if (NOT_READY_CODES.has(code)) {
          setPendingLvSid(sid);
          return;
        }
        showError(translateError(e, "failedToClaim"));
      }
    })();
  }, [lvSid, lvHash, statusSessionId, claim, showError, showSuccess, t, translateError]);

  useEffect(() => {
    const sid = pendingLvSid;
    if (!sid) return;
    if (didAutoClaim.current) return;

    const st = data?.status?.linkvertise;
    if (!st) return;
    if (st.sessionId && st.sessionId !== sid) return;
    if (st.state !== "claimable") return;

    didAutoClaim.current = true;
    (async () => {
      try {
        const r = await claim("linkvertise", sid);
        setPendingLvSid(null);
        showSuccess(t("earnedSuccess", { coins: r.rewardCoins }));
      } catch (e: unknown) {
        didAutoClaim.current = false;
        showError(translateError(e, "failedToClaim"));
      }
    })();
  }, [pendingLvSid, data?.status?.linkvertise, claim, showError, showSuccess, t, translateError]);

  const onStart = async (method: "linkvertise") => {
    try {
      if (!canShow) {
        showError(t("earnDisabledToast"));
        return;
      }
      if (method === "linkvertise" && !showLinkvertise) {
        showError(t("linkvertiseDisabledToast"));
        return;
      }

      if (method === "linkvertise") {
        const st = data?.status?.linkvertise;
        const sid = st?.sessionId;
        if (st?.state === "claimable" && sid) {
          await onClaim("linkvertise");
          return;
        }
      }

      const r = await start(method);
      const safeUrl = getSafeHttpUrl(r?.linkvertise?.url);
      if (method === "linkvertise" && safeUrl) {
        window.location.assign(safeUrl);
      }
    } catch (e: unknown) {
      showError(translateError(e, "failedToStart"));
    }
  };

  const onClaim = async (method: "linkvertise") => {
    try {
      const sessionId = data?.status?.[method]?.sessionId;
      if (!sessionId) throw new Error("ERR_EARN_SESSION_NOT_FOUND");
      const r = await claim(method, sessionId);
      showSuccess(t("earnedSuccess", { coins: r.rewardCoins }));
    } catch (e: unknown) {
      const code = e instanceof Error ? e.message : String(e || "");
      if (code === "ERR_EARN_LV_NOT_VERIFIED") {
        const r = await start(method);
        const safeUrl = getSafeHttpUrl(r?.linkvertise?.url);
        if (safeUrl) {
          window.location.assign(safeUrl);
          return;
        }
      }
      showError(translateError(e, "failedToClaim"));
    }
  };

  const onClaimDiscord = async (serverId: string) => {
    try {
      const r = await claimDiscord(serverId);
      showSuccess(t("earnedSuccess", { coins: r.rewardCoins }));
    } catch (e: unknown) {
      showError(translateError(e, "failedToClaim"));
    }
  };

  const onLinkDiscord = async () => {
    try {
      await linkDiscord();
    } catch (e: unknown) {
      showError(translateError(e, "discordLinkFailed"));
    }
  };

  if (loading) {
    return <EarnSkeleton />;
  }

  if (error) {
    return (
      <div className="flex flex-col bg-background min-h-screen">
        <ErrorState
          icon={<Coins strokeWidth={1.5} className="w-[64px] h-[64px] sm:w-[80px] sm:h-[80px]" />}
          kicker={t("loadError")}
          title={t("failedToLoadEarn")}
          errorString={error}
          description={<ErrorDescription error={error} topic="Earn" />}
          buttons={
            <>
              <button
                onClick={() => void refresh({ force: true })}
                className="flex items-center gap-2 bg-[#FF5722] text-white hover:bg-[#ff6939] px-4 py-2 rounded-md text-[13px] font-medium transition-colors"
              >
                <RefreshCw className="w-[14px] h-[14px]" />
                {t("retry")}
              </button>
              <DashboardButton variant="secondary" />
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen text-foreground font-sans">
      <div className="flex flex-col space-y-8">
        {canShow && <EarnHeader coins={typeof data?.userCoins === "number" ? data.userCoins : undefined} />}
        <EarnList
          canShow={canShow}
          data={data}
          showLinkvertise={showLinkvertise}
          showDiscord={showDiscord}
          starting={starting}
          claiming={claiming}
          linkingDiscord={linkingDiscord}
          onStart={onStart}
          onClaimDiscord={onClaimDiscord}
          onLinkDiscord={onLinkDiscord}
        />
      </div>
    </div>
  );
}

export default function EarnPage() {
  return (
    <Suspense fallback={<EarnSkeleton />}>
      <EarnContent />
    </Suspense>
  );
}
