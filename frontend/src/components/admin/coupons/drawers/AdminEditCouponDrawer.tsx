import React, { useState } from "react";
import { Drawer } from "@/components/ui/Drawer";
import { SelectDropdown } from "@/components/ui/SelectDropdown";
import { Loader2, Edit2, Tag, Trash2, Ban, Power, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { useUpdateCoupon } from "@/hooks/admin/coupons";
import type { AdminCouponItem, UpdateCouponPayload } from "@/components/admin/coupons/types";
import { CouponPlansSelector, type PlanOption } from "./CouponPlansSelector";

interface AdminEditCouponDrawerProps {
  coupon: AdminCouponItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onDeleteClick?: (coupon: AdminCouponItem) => void;
  plans: PlanOption[];
  currency?: string;
}

function toLocalDateTimeInput(value?: string | null): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminEditCouponDrawer({
  coupon,
  isOpen,
  onClose,
  onSuccess,
  onDeleteClick,
  plans,
  currency = "USD",
}: AdminEditCouponDrawerProps) {
  const t = useTranslations("Admin.coupons");
  const tCommon = useTranslations("Common");

  const [form, setForm] = useState<UpdateCouponPayload>({});
  const { updateCoupon, saving, error, setError } = useUpdateCoupon(() => {
    onSuccess();
    onClose();
  });

  const resetKey = isOpen && coupon ? coupon : null;
  const [prevResetKey, setPrevResetKey] = useState<AdminCouponItem | null>(null);
  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey);
    if (resetKey) {
      setForm({
        code: resetKey.code,
        type: resetKey.type,
        value: resetKey.value,
        validFrom: toLocalDateTimeInput(resetKey.validFrom),
        validUntil: toLocalDateTimeInput(resetKey.validUntil),
        maxRedemptions: resetKey.maxRedemptions ?? 0,
        appliesToPlanIds: resetKey.appliesToPlanIds || [],
        enabled: resetKey.enabled,
      });
      setError(null);
    }
  }

  if (!coupon) return null;

  const handleSubmit = async () => {
    if (!form.code?.trim()) return;
    await updateCoupon(coupon.id, {
      ...form,
      code: form.code.trim().toUpperCase(),
    });
  };

  const handleToggleStatus = async () => {
    await updateCoupon(coupon.id, { enabled: !form.enabled });
  };

  const togglePlan = (planId: string) => {
    setForm((prev) => {
      const current = prev.appliesToPlanIds || [];
      const exists = current.includes(planId);
      return {
        ...prev,
        appliesToPlanIds: exists
          ? current.filter((id) => id !== planId)
          : [...current, planId],
      };
    });
  };

  const hasValidRange =
    !form.validFrom ||
    !form.validUntil ||
    new Date(form.validFrom).getTime() <= new Date(form.validUntil).getTime();

  const isFormValid =
    (form.code?.trim().length ?? 0) > 0 &&
    Number.isFinite(form.value ?? 0) &&
    (form.value ?? 0) > 0 &&
    (form.type !== "percentage" || (form.value ?? 0) <= 100) &&
    Number.isInteger(form.maxRedemptions ?? 0) &&
    (form.maxRedemptions ?? 0) >= 0 &&
    hasValidRange;
  const isUsed = (coupon.redeemedCount ?? 0) > 0;

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={`${t("editCoupon")}: ${coupon.code}`}
      subtitle={t("editCouponSubtitle")}
      icon={<Edit2 size={20} />}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {onDeleteClick && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onDeleteClick(coupon);
              }}
              disabled={saving || isUsed}
              title={isUsed ? t("deleteWarning2") : undefined}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
                saving || isUsed
                  ? "border-line bg-surface-4 text-fg-faint cursor-not-allowed"
                  : "border-red-500/20 bg-red-500/10 text-red-500 hover:bg-red-500/20"
              }`}
            >
              <Trash2 size={14} className="shrink-0" />
              <span>{t("deleteCoupon")}</span>
            </button>
          )}

          {form.enabled ? (
            <button
              type="button"
              onClick={handleToggleStatus}
              disabled={saving}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
                saving
                  ? "border-line bg-surface-4 text-fg-faint cursor-not-allowed"
                  : "border-line bg-transparent text-fg-dim hover:border-line-card hover:text-fg-secondary hover:bg-foreground/5"
              }`}
            >
              <Ban size={14} className="shrink-0" />
              <span>{t("disableCoupon")}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleToggleStatus}
              disabled={saving}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors ${
                saving
                  ? "border-line bg-surface-4 text-fg-faint cursor-not-allowed"
                  : "border-line bg-transparent text-fg-dim hover:border-line-card hover:text-fg-secondary hover:bg-foreground/5"
              }`}
            >
              <Power size={14} className="shrink-0" />
              <span>{t("enableCoupon")}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving || !isFormValid}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-all ${
              saving || !isFormValid
                ? "bg-surface-4 text-fg-dim border border-line cursor-not-allowed"
                : "bg-[#FF5722] border border-[#FF5722] text-white hover:bg-[#F4511E]"
            }`}
          >
            {saving ? <Loader2 size={14} className="animate-spin shrink-0" /> : <Save size={14} className="shrink-0" />}
            <span>{tCommon("saveChanges")}</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
              {t("codeLabel")} <span className="text-[#FF5722]">*</span>
            </label>
            <div className="relative">
              <input
                value={form.code || ""}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                className="w-full bg-surface-5 border border-line-subtle rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#FF5722]/50 tracking-wider transition-colors uppercase"
                placeholder={t("codePlaceholder")}
              />
              <Tag size={16} className="absolute end-3 top-3 text-foreground/30 pointer-events-none" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
              {t("typeLabel")} <span className="text-[#FF5722]">*</span>
            </label>
            <SelectDropdown<"percentage" | "fixed">
              value={(form.type as "percentage" | "fixed") || "percentage"}
              onChange={(val) => setForm({ ...form, type: val })}
              options={[
                { label: t("percentage"), value: "percentage" },
                { label: `${t("fixed")} (${currency})`, value: "fixed" },
              ]}
              className="w-full"
              buttonClassName="h-[42px] text-sm bg-surface-5 border border-line-subtle text-foreground hover:border-[#FF5722]/50 hover:bg-surface-card"
              menuClassName="bg-surface-3 border border-line-subtle"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
              {t("valueLabel")} <span className="text-[#FF5722]">*</span>
            </label>
            <input
              type="number"
              min="0"
              max={form.type === "percentage" ? 100 : undefined}
              step="0.01"
              value={form.value ?? 0}
              onChange={(e) => setForm({ ...form, value: Number(e.target.value) || 0 })}
              className="w-full bg-surface-5 border border-line-subtle rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#FF5722]/50 transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
              {t("maxUsesLabel")}
            </label>
            <input
              type="number"
              min="0"
              value={form.maxRedemptions ?? 0}
              onChange={(e) => setForm({ ...form, maxRedemptions: Number(e.target.value) || 0 })}
              className="w-full bg-surface-5 border border-line-subtle rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#FF5722]/50 transition-colors"
            />
          </div>
        </div>

        <hr className="border-foreground/[0.06]" />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
              {t("validFromLabel")}
            </label>
            <input
              type="datetime-local"
              value={form.validFrom || ""}
              onChange={(e) => setForm({ ...form, validFrom: e.target.value || null })}
              className="w-full bg-surface-5 border border-line-subtle rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#FF5722]/50 transition-colors"
            />
            <p className="text-[11px] text-fg-faint mt-1.5">{t("validFromHelper")}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
              {t("validUntilLabel")}
            </label>
            <input
              type="datetime-local"
              value={form.validUntil || ""}
              onChange={(e) => setForm({ ...form, validUntil: e.target.value || null })}
              className="w-full bg-surface-5 border border-line-subtle rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#FF5722]/50 transition-colors"
            />
            <p className="text-[11px] text-fg-faint mt-1.5">{t("validUntilHelper")}</p>
          </div>
        </div>

        <CouponPlansSelector
          plans={plans}
          selectedPlanIds={form.appliesToPlanIds || []}
          onTogglePlan={togglePlan}
        />
      </div>
    </Drawer>
  );
}
