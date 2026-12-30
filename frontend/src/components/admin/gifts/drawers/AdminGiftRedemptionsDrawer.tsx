import React from "react";
import { Drawer, UserAvatar, EmptyState } from "@/components/ui";
import { AdminGiftRedemptionsSkeleton } from "@/components/skeletons/admin/gifts";
import { Users } from "lucide-react";
import { Pagination } from "@/components/Pagination";
import { Link } from "@/i18n/routing";
import { useFormatter, useTranslations } from "next-intl";
import { useGiftRedemptions } from "@/hooks/admin/gift";

interface AdminGiftRedemptionsDrawerProps {
  giftId: string | null;
  onClose: () => void;
}

export function AdminGiftRedemptionsDrawer({
  giftId,
  onClose,
}: AdminGiftRedemptionsDrawerProps) {
  const t = useTranslations('Admin.gifts');
  const tCommon = useTranslations('Common');
  const format = useFormatter();

  const {
    redemptions,
    giftCode,
    loading,
    error,
    currentPage,
    setCurrentPage,
    pagination,
  } = useGiftRedemptions(giftId);

  return (
    <Drawer
      isOpen={!!giftId}
      onClose={onClose}
      title={t('giftRedemptions')}
      subtitle={giftCode ? t('viewingRedemptions', { code: giftCode }) : tCommon('loading')}
      icon={<Users size={20} />}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-line bg-surface-4 px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-fg-dim transition-colors hover:bg-surface-5 hover:text-fg-secondary"
          >
            {tCommon('close')}
          </button>
        </div>
      }
    >
      {loading && redemptions.length === 0 ? (
        <AdminGiftRedemptionsSkeleton />
      ) : error ? (
        <div className="p-3 m-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-sm">
          {error}
        </div>
      ) : redemptions.length === 0 ? (
        <EmptyState icon={Users} title={t('noRedemptions')} />
      ) : (
        <div className="-mx-6 sm:-mx-8">
          <div className="hidden gap-4 grid-cols-[1.5fr_1.5fr_1fr] border-b border-foreground/[0.06] px-6 sm:px-8 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/30 md:grid pt-4">
            <span>{tCommon('username')}</span>
            <span>{tCommon('email')}</span>
            <span className="text-end">{t('redeemedAt')}</span>
          </div>
          <div className="divide-y divide-foreground/[0.06]">
            {redemptions.map((r, i) => (
              <div
                key={i}
                className="group grid grid-cols-1 gap-4 px-6 sm:px-8 py-4 transition hover:bg-foreground/[0.015] md:grid-cols-[1.5fr_1.5fr_1fr] md:items-center"
              >
                <div className="min-w-0">
                  <p className="mb-1 text-[9px] uppercase tracking-wider text-foreground/15 md:hidden">{tCommon('username')}</p>
                  <Link
                    href={r.user?.id ? `/admin/users/${r.user.id}` : "#"}
                    className={`flex items-center gap-2 group/user ${r.user?.id ? "cursor-pointer" : "cursor-default pointer-events-none"}`}
                  >
                    <UserAvatar
                      src={r.user?.profilePicture}
                      username={r.user?.username}
                      email={r.user?.email}
                      size="sm"
                      rounded="sm"
                      alt={tCommon('avatar')}
                      className="bg-foreground/[0.05] border-foreground/[0.05]"
                    />
                    <div>
                      <span className={`block truncate text-sm text-fg-body ${r.user?.id ? "group-hover/user:text-[#FF5722] transition-colors" : ""}`}>
                        {r.user?.username || tCommon('deletedUser')}
                      </span>
                      <span className="block truncate font-mono text-[10px] text-fg-subtle mt-0.5">
                        {r.user?.id || tCommon('deletedUser')}
                      </span>
                    </div>
                  </Link>
                </div>

                <div className="min-w-0">
                  <p className="mb-1 text-[9px] uppercase tracking-wider text-foreground/15 md:hidden">{tCommon('email')}</p>
                  <span className="block truncate text-sm text-fg-dim">
                    {r.user?.email || "—"}
                  </span>
                </div>

                <div className="min-w-0 md:text-end">
                  <p className="mb-1 text-[9px] uppercase tracking-wider text-foreground/15 md:hidden">{t('redeemedAt')}</p>
                  <span className="text-xs text-fg-subtle">
                    {r.redeemedAt ? format.dateTime(new Date(r.redeemedAt), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : "—"}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <div className="p-4 border-t border-foreground/[0.06]">
              <Pagination
                currentPage={currentPage}
                totalPages={pagination.totalPages}
                totalItems={pagination.total}
                pageSize={10}
                onPageChange={setCurrentPage}
                loading={loading}
                itemName={t('giftRedemptions')}
              />
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}
