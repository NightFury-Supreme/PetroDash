"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Users } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/Pagination";
import { ReferredUsersTableSkeleton } from "@/components/skeletons/referrals";
import { ReferralRow } from "../ReferralRow";
import type { ReferralUser } from "../types";

interface ReferredUsersTableProps {
  readonly users: ReferralUser[];
  readonly loading: boolean;
  readonly page: number;
  readonly totalUsers: number;
  readonly totalPages: number;
  readonly pageSize: number;
  readonly onPageChange: (page: number) => void;
}

export function ReferredUsersTable({
  users,
  loading,
  page,
  totalUsers,
  totalPages,
  pageSize,
  onPageChange,
}: ReferredUsersTableProps) {
  const t = useTranslations("Referrals");
  const tCommon = useTranslations('Common');

  return (
    <section aria-label={t("referredUsers")}>
      <div className="mb-4 sm:mb-5 flex items-end justify-between border-t border-foreground/[0.06] pt-6 sm:pt-7">
        <div>
          <h2 className="text-base font-semibold text-foreground">{t("referredUsers")}</h2>
          <p className="mt-1 text-xs text-fg-dim">{t("referredUsersSubtitle")}</p>
        </div>
      </div>

      <div
        role="row"
        className="hidden gap-4 grid-cols-[minmax(260px,1fr)_180px_140px] border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/25 md:grid"
      >
        <span role="columnheader">{tCommon('user')}</span>
        <span role="columnheader">{t("tableJoined")}</span>
        <span role="columnheader" className="text-end">{tCommon('status')}</span>
      </div>

      <div
        role="rowgroup"
        className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0"
        aria-live="polite"
        aria-busy={loading}
      >
        {loading ? (
          <ReferredUsersTableSkeleton />
        ) : users.length === 0 ? (
          <EmptyState
            icon={Users}
            title={t("noReferrals")}
            description={t("noReferralsHint")}
          />
        ) : (
          users.map((user, index) => (
            <ReferralRow key={`${user.email}-${index}`} user={user} />
          ))
        )}
      </div>

      <Pagination
        currentPage={page}
        totalPages={totalPages}
        totalItems={totalUsers}
        pageSize={pageSize}
        onPageChange={onPageChange}
        loading={loading}
        itemName={t("suffixUsers")}
      />
    </section>
  );
}
