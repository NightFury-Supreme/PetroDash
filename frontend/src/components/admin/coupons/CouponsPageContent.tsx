"use client";

import React, { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AdminStoreCouponsSkeleton } from "@/components/skeletons/admin/store";
import { useCouponsList } from "@/hooks/admin/coupons";
import { CouponsHeader } from "./CouponsHeader";
import { CouponsList } from "./CouponsList";
import { AdminCouponFilters } from "./AdminCouponFilters";
import { AdminCreateCouponDrawer } from "./drawers/AdminCreateCouponDrawer";
import { AdminEditCouponDrawer } from "./drawers/AdminEditCouponDrawer";
import { AdminDeleteCouponDrawer } from "./drawers/AdminDeleteCouponDrawer";
import type { AdminCouponItem } from "./types";

export function CouponsPageContent() {
  const tErrorBackend = useTranslations('BackendErrors');
  const tCommon = useTranslations('Common');
  const format = useFormatter();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedForEdit, setSelectedForEdit] = useState<AdminCouponItem | null>(null);
  const [selectedForDelete, setSelectedForDelete] = useState<AdminCouponItem | null>(null);

  const {
    coupons,
    plans,
    currency,
    page,
    pagination,
    loading,
    error,
    searchQuery,
    setSearchQuery,
    statusFilter,
    setStatusFilter,
    typeFilter,
    setTypeFilter,
    sort,
    setSort,
    handlePageChange,
    refetch,
    refresh,
  } = useCouponsList();

  if (loading && coupons.length === 0 && !searchQuery && statusFilter === 'all' && typeFilter === 'all') {
    return <AdminStoreCouponsSkeleton />;
  }

  const startItem = pagination.total === 0 ? 0 : (page - 1) * 10 + 1;
  const endItem = Math.min(page * 10, pagination.total);

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-sm">
          {tErrorBackend.has(error) ? tErrorBackend(error) : error}
        </div>
      )}

      <CouponsHeader onCreateNew={() => setIsCreateOpen(true)} />

      <AdminCouponFilters
        status={statusFilter}
        type={typeFilter}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        sort={sort}
        onStatusChange={setStatusFilter}
        onTypeChange={setTypeFilter}
        onSortChange={setSort}
        onFilter={refresh}
        loading={loading}
      />

      <CouponsList
        coupons={coupons}
        currency={currency}
        onManage={(coupon) => setSelectedForEdit(coupon)}
        onDeleteClick={(coupon) => setSelectedForDelete(coupon)}
      />

      {pagination.totalPages > 1 && (
        <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-foreground/[0.06] pt-5">
          <p className="text-[11px] text-fg-faint tabular-nums">
            {tCommon('showing')} {format.number(startItem)} - {format.number(endItem)} {tCommon('of')} {format.number(pagination.total)}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => handlePageChange(Math.max(1, page - 1))}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-foreground/[0.08] text-fg-dim transition hover:bg-foreground/[0.04] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
              aria-label={tCommon('previousPage')}
            >
              <ChevronLeft size={14} className="rtl:rotate-180" />
            </button>
            <div className="flex items-center px-2">
              <span className="text-xs font-medium text-fg-secondary tabular-nums">
                {format.number(page)} <span className="text-fg-faint mx-1">/</span> {format.number(pagination.totalPages)}
              </span>
            </div>
            <button
              type="button"
              disabled={page >= pagination.totalPages || loading}
              onClick={() => handlePageChange(Math.min(pagination.totalPages, page + 1))}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-foreground/[0.08] text-fg-dim transition hover:bg-foreground/[0.04] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
              aria-label={tCommon('nextPage')}
            >
              <ChevronRight size={14} className="rtl:rotate-180" />
            </button>
          </div>
        </div>
      )}

      <AdminCreateCouponDrawer
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={() => refetch()}
        plans={plans}
        currency={currency}
      />

      <AdminEditCouponDrawer
        coupon={selectedForEdit}
        isOpen={Boolean(selectedForEdit)}
        onClose={() => setSelectedForEdit(null)}
        onSuccess={() => refetch()}
        onDeleteClick={(coupon) => {
          setSelectedForEdit(null);
          setSelectedForDelete(coupon);
        }}
        plans={plans}
        currency={currency}
      />

      <AdminDeleteCouponDrawer
        isOpen={Boolean(selectedForDelete)}
        onClose={() => setSelectedForDelete(null)}
        onSuccess={() => refetch()}
        couponId={selectedForDelete?.id || null}
        couponCode={selectedForDelete?.code || null}
      />
    </div>
  );
}

export default CouponsPageContent;
