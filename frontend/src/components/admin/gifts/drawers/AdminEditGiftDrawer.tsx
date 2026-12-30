import React, { useState } from "react";
import { Drawer } from "@/components/ui/Drawer";
import { SelectDropdown } from "@/components/ui/SelectDropdown";
import { AdminEditGiftSkeleton } from "@/components/skeletons/admin/gifts";
import { AdminDeleteGiftDrawer } from "./AdminDeleteGiftDrawer";
import { Loader2, Edit2, Tag, FileText, Infinity, Coins, Cpu, MemoryStick, HardDrive, Server } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEditAdminGift } from "@/hooks/admin/gift";
import { useBillingConfig } from "@/hooks/billing";

interface AdminEditGiftDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  giftId: string | null;
}

export function AdminEditGiftDrawer({
  isOpen,
  onClose,
  onSuccess,
  giftId,
}: AdminEditGiftDrawerProps) {
  const t = useTranslations('Admin.gifts');
  const tCommon = useTranslations('Common');
  const { isHourly } = useBillingConfig();

  const [showDelete, setShowDelete] = useState(false);
  const { form, setForm, loading, saving, error, updateGift } = useEditAdminGift(
    giftId,
    isOpen,
    () => {
      onSuccess();
      onClose();
    }
  );

  const handleSubmit = async () => {
    if (!form.code.trim()) return;
    await updateGift({ coinsOnly: isHourly });
  };

  const isFormValid = form.code.trim().length > 0;

  return (
    <>
      <Drawer
        isOpen={isOpen && !showDelete}
        onClose={onClose}
        title={t('editGift')}
        subtitle={t('editGiftSubtitle')}
        icon={<Edit2 size={20} />}
        footer={
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <button
              onClick={() => setShowDelete(true)}
              disabled={saving || loading}
              className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-red-500/20 bg-red-500/10 px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-red-600 dark:text-red-400 transition-colors hover:bg-red-500/20 hover:border-red-500/30 disabled:opacity-50"
            >
              {t('deleteGift')}
            </button>
            <button
              onClick={handleSubmit}
              disabled={saving || loading || !isFormValid}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-all ${saving || loading || !isFormValid
                ? "bg-surface-4 text-fg-dim border border-line cursor-not-allowed"
                : "bg-[#FF5722] border border-[#FF5722] text-white hover:bg-[#F4511E]"
                }`}
            >
              {saving ? (
                <>
                  <Loader2 size={14} className="animate-spin shrink-0" /> {t('saving')}
                </>
              ) : (
                t('saveChanges')
              )}
            </button>
          </div>
        }
      >
        {loading ? (
          <AdminEditGiftSkeleton />
        ) : (
          <div className="space-y-6">
            {error && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-sm">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
                  <Tag size={12} /> {t('codeLabel')} *
                </label>
                <input
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  disabled={saving}
                  placeholder={t('codePlaceholder')}
                  className="w-full bg-surface-5 border border-line-subtle rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#FF5722]/50 uppercase"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
                  <FileText size={12} /> {t('descriptionLabel')}
                </label>
                <input
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  disabled={saving}
                  placeholder={t('descriptionPlaceholder')}
                  className="w-full bg-surface-5 border border-line-subtle rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#FF5722]/50"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
                  <Infinity size={12} /> {t('maxUsesLabel')}
                </label>
                <input
                  type="number"
                  min="0"
                  value={form.maxRedemptions}
                  onChange={(e) => setForm({ ...form, maxRedemptions: Number(e.target.value) })}
                  disabled={saving}
                  className="w-full bg-surface-5 border border-line-subtle rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#FF5722]/50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
                  {t('enabledLabel')}
                </label>
                <SelectDropdown
                  value={form.enabled ? "true" : "false"}
                  onChange={(val) => setForm({ ...form, enabled: val === "true" })}
                  disabled={saving}
                  options={[
                    { label: tCommon('yes'), value: "true" },
                    { label: tCommon('no'), value: "false" },
                  ]}
                  className="w-full"
                  buttonClassName="h-[42px] px-4 text-sm bg-surface-5 border-line-subtle text-foreground hover:border-[#FF5722]/50"
                  menuClassName="bg-surface-3 border-line-subtle"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
                  {t('validFromLabel')}
                </label>
                <input
                  type="datetime-local"
                  value={form.validFrom}
                  onChange={(e) => setForm({ ...form, validFrom: e.target.value })}
                  disabled={saving}
                  className="w-full min-w-0 h-[42px] bg-surface-5 border border-line-subtle rounded-lg px-4 text-sm text-fg-dim focus:text-foreground focus:outline-none focus:border-[#FF5722]/50"
                />
                <p className="text-[10px] text-fg-faint mt-1">{t('validFromHelper')}</p>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
                  {t('validUntilLabel')}
                </label>
                <input
                  type="datetime-local"
                  value={form.validUntil}
                  onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
                  disabled={saving}
                  className="w-full min-w-0 h-[42px] bg-surface-5 border border-line-subtle rounded-lg px-4 text-sm text-fg-dim focus:text-foreground focus:outline-none focus:border-[#FF5722]/50"
                />
                <p className="text-[10px] text-fg-faint mt-1">{t('validUntilHelper')}</p>
              </div>
            </div>

            <hr className="border-foreground/[0.06]" />

            <div>
              <h3 className="text-sm font-semibold text-foreground mb-1">{t('rewardsLabel')}</h3>
              {isHourly && (
                <p className="mb-3 text-xs text-fg-dim">{t('coinsOnlyHourlyNote')}</p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
                    <Coins size={12} className="text-fg-subtle" /> {t('coinsLabel')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.coins}
                    onChange={(e) => setForm({ ...form, coins: Number(e.target.value) })}
                    disabled={saving}
                    className="w-full bg-surface-5 border border-line-subtle rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#FF5722]/50"
                  />
                </div>
                <div className={isHourly ? 'opacity-40 pointer-events-none select-none' : ''} aria-disabled={isHourly}>
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
                    <Cpu size={12} className="text-fg-subtle" /> {t('cpuLabel')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.cpuPercent}
                    onChange={(e) => setForm({ ...form, cpuPercent: Number(e.target.value) })}
                    disabled={saving || isHourly}
                    aria-disabled={saving || isHourly}
                    className="w-full bg-surface-5 border border-line-subtle rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#FF5722]/50"
                  />
                </div>
                <div className={isHourly ? 'opacity-40 pointer-events-none select-none' : ''} aria-disabled={isHourly}>
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
                    <MemoryStick size={12} className="text-fg-subtle" /> {t('ramLabel')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.memoryMb}
                    onChange={(e) => setForm({ ...form, memoryMb: Number(e.target.value) })}
                    disabled={saving || isHourly}
                    aria-disabled={saving || isHourly}
                    className="w-full bg-surface-5 border border-line-subtle rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#FF5722]/50"
                  />
                </div>
                <div className={isHourly ? 'opacity-40 pointer-events-none select-none' : ''} aria-disabled={isHourly}>
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
                    <HardDrive size={12} className="text-fg-subtle" /> {t('diskLabel')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.diskMb}
                    onChange={(e) => setForm({ ...form, diskMb: Number(e.target.value) })}
                    disabled={saving || isHourly}
                    aria-disabled={saving || isHourly}
                    className="w-full bg-surface-5 border border-line-subtle rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#FF5722]/50"
                  />
                </div>
                <div className={isHourly ? 'opacity-40 pointer-events-none select-none' : ''} aria-disabled={isHourly}>
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-fg-dim mb-2">
                    <Server size={12} className="text-fg-subtle" /> {t('slotsLabel')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.serverSlots}
                    onChange={(e) => setForm({ ...form, serverSlots: Number(e.target.value) })}
                    disabled={saving || isHourly}
                    aria-disabled={saving || isHourly}
                    className="w-full bg-surface-5 border border-line-subtle rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#FF5722]/50"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      <AdminDeleteGiftDrawer
        isOpen={showDelete}
        onClose={() => setShowDelete(false)}
        onSuccess={() => {
          setShowDelete(false);
          onSuccess();
          onClose();
        }}
        giftId={giftId}
        giftCode={form.code}
      />
    </>
  );
}
