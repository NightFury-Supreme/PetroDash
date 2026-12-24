"use client";

import React from "react";
import { Gift, Coins, Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { Drawer } from "@/components/ui/Drawer";
import { useCreateGift } from "./hooks/useCreateGift";

interface GiftCreateDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export function GiftCreateDrawer({ isOpen, onClose, onCreated }: GiftCreateDrawerProps) {
  const t = useTranslations("Gift");
  const tCommon = useTranslations('Common');
  const {
    coins,
    maxRedemptions,
    expiresInDays,
    description,
    creating,
    createdCode,
    coinValue,
    redemptionValue,
    totalCost,
    profileCoins,
    setCoins,
    setMaxRedemptions,
    setExpiresInDays,
    setDescription,
    handleSubmit,
    reset,
    copyCreatedCode,
  } = useCreateGift();

  const handleClose = () => { reset(); onClose(); };
  const handleDone = () => { reset(); onCreated(); onClose(); };

  const inputCls =
    "w-full rounded-lg border border-line bg-surface-4 px-4 py-2.5 text-sm text-fg-secondary placeholder-fg-dim outline-none transition-colors focus:border-[#FF5722]/60 focus-visible:ring-1 focus-visible:ring-[#FF5722]";

  /* ---- Success body ---- */
  const successBody = createdCode ? (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-semibold text-foreground">{t("giftCodeReady")}</h2>
        <p className="mt-1 text-sm text-fg-dim">{t("shareCode")}</p>

        <div className="mt-5 flex items-center gap-3">
          <div className="min-w-0 flex-1 rounded-lg border border-line bg-surface-4 px-4 py-3 text-center">
            <p className="break-all font-mono text-lg font-bold tracking-[0.15em] text-[#FF5722]">
              {createdCode}
            </p>
          </div>
          <button
            type="button"
            onClick={copyCreatedCode}
            aria-label={tCommon('copy')}
            className="inline-flex h-[52px] shrink-0 items-center justify-center gap-2 rounded-lg border border-[#FF5722] bg-[#FF5722] px-4 text-sm font-medium text-white transition-colors hover:bg-[#F4511E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/50"
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            {tCommon('copy')}
          </button>
        </div>
      </div>

      <div className="border-t border-line pt-6">
        <p className="text-xs font-medium uppercase tracking-widest text-fg-subtle">{t("codeDetails")}</p>
        <div className="mt-4 space-y-3">
          {[
            { label: t("labelReward"), value: `${coinValue.toLocaleString()} ${t("coinsUnit")}` },
            { label: t("labelMaxRedemptions"), value: String(redemptionValue) },
            { label: t("labelExpiresIn"), value: t("labelDays", { n: Number(expiresInDays) }) },
            ...(description.trim() ? [{ label: t("labelDescription"), value: description.trim() }] : []),
          ].map(({ label, value }) => (
            <div key={label} className="flex items-start justify-between gap-4">
              <span className="text-xs text-fg-dim shrink-0">{label}</span>
              <span className="text-sm font-medium text-fg-secondary text-right break-words max-w-[70%]">{value}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  ) : null;

  /* ---- Form body ---- */
  const formBody = (
    <form id="gift-create-form" onSubmit={handleSubmit}>
      <h2 className="text-base font-semibold text-foreground">{t("drawerCreateTitle")}</h2>
      <p className="mt-0.5 mb-6 text-sm text-fg-dim">
        {t("drawerCreateSubtitle")}
      </p>

      <div>
        <label className="mb-2 mt-5 block text-sm font-medium text-fg-secondary">
          {t("coinsToShare")} <span className="text-[#FF5722]" aria-hidden="true">*</span>
        </label>
        <input
          type="number"
          min="1"
          max="1000000"
          value={coins}
          onChange={(e) => {
            const val = e.target.value;
            if (val.length > 8) return;
            setCoins(val);
          }}
          placeholder={t("coinsPlaceholder")}
          className={inputCls}
          required
        />
      </div>

      <div>
        <label className="mb-2 mt-5 block text-sm font-medium text-fg-secondary">
          {t("maxRedemptions")} <span className="text-[#FF5722]" aria-hidden="true">*</span>
        </label>
        <input
          type="number"
          min="1"
          max="100"
          value={maxRedemptions}
          onChange={(e) => {
            const val = e.target.value;
            if (val.length > 4) return;
            setMaxRedemptions(val);
          }}
          placeholder="e.g. 1"
          className={inputCls}
          required
        />
      </div>

      <div>
        <label className="mb-2 mt-5 block text-sm font-medium text-fg-secondary">
          {t("expiresInDays")} <span className="text-[#FF5722]" aria-hidden="true">*</span>
        </label>
        <input
          type="number"
          min="1"
          max="180"
          value={expiresInDays}
          onChange={(e) => {
            const val = e.target.value;
            if (val.length > 4) return;
            setExpiresInDays(val);
          }}
          placeholder="e.g. 30"
          className={inputCls}
          required
        />
      </div>

      <div>
        <label className="mb-2 mt-5 flex items-center justify-between text-sm font-medium text-fg-secondary">
          <span>{t("descriptionLabel")}</span>
          <span className="text-xs font-normal text-fg-subtle">
            {description.length > 0 ? `${description.length}/100` : t("descriptionOptional")}
          </span>
        </label>
        <textarea
          value={description}
          onChange={(e) => {
            const val = e.target.value;
            if (val.length > 100) return;
            setDescription(val);
          }}
          placeholder={t("descriptionPlaceholder")}
          rows={3}
          maxLength={100}
          className={`${inputCls} resize-none`}
        />
      </div>

      {/* Cost summary */}
      <div className="mt-8 rounded-xl border border-line bg-surface-4 p-5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-fg-dim">{t("totalCost")}</span>
          <span className="text-sm text-fg-dim truncate ml-4">
            {coinValue.toLocaleString()} × {t("redemptionsLabel", { n: redemptionValue })}
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center gap-2 shrink-0">
            <Coins className="h-5 w-5 text-[#FF5722]" aria-hidden="true" />
            <span className="text-base text-fg-secondary">{t("coinsReserved")}</span>
          </div>
          <span className={`text-2xl font-semibold truncate ml-4 ${totalCost > profileCoins ? "text-red-600 dark:text-red-400" : "text-foreground"}`}>
            {totalCost.toLocaleString()}
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs">
          <span className="text-fg-faint shrink-0">{t("yourBalance")}</span>
          <span className={`truncate ml-4 ${totalCost > profileCoins ? "text-red-600 dark:text-red-400 font-medium" : "text-fg-dim"}`}>
            {profileCoins.toLocaleString()} {t("coinsUnit")}
          </span>
        </div>
      </div>
    </form>
  );

  /* ---- Footer ---- */
  const footer = (
    <div className="flex items-center justify-end gap-2 w-full">
      {createdCode ? (
        <button
          onClick={handleDone}
          className="flex w-full items-center justify-center rounded-lg bg-[#FF5722] border border-[#FF5722] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#F4511E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/50"
        >
          {t("close")}
        </button>
      ) : (
        <button
          form="gift-create-form"
          type="submit"
            disabled={creating}
            className="flex min-w-[140px] items-center justify-center gap-2 rounded-lg bg-[#FF5722] border border-[#FF5722] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#F4511E] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/50"
          >
            {creating ? t("creating") : t("createGift")}
          </button>
      )}
    </div>
  );

  return (
    <Drawer
      isOpen={isOpen}
      onClose={handleClose}
      title={createdCode ? t("drawerCreatedTitle") : t("drawerCreateTitle")}
      subtitle={createdCode ? t("drawerCreatedSubtitle") : t("drawerCreateSubtitle")}
      icon={
        createdCode
          ? <Check className="text-status-success" size={22} aria-hidden="true" />
          : <Gift className="text-fg-secondary" size={22} aria-hidden="true" />
      }
      footer={footer}
    >
      {createdCode ? successBody : formBody}
    </Drawer>
  );
}
