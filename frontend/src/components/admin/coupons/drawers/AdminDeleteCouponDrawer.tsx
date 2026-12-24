import React from "react";
import { DeleteDrawer } from "@/components/ui/DeleteDrawer";
import { useTranslations } from "next-intl";
import { useDeleteCoupon } from "@/hooks/admin/coupons";

interface AdminDeleteCouponDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  couponId: string | null;
  couponCode: string | null;
}

export function AdminDeleteCouponDrawer({
  isOpen,
  onClose,
  onSuccess,
  couponId,
  couponCode,
}: AdminDeleteCouponDrawerProps) {
  const t = useTranslations('Admin.coupons');
  const tCommon = useTranslations('Common');
  const { deleteCoupon } = useDeleteCoupon(() => {
    onSuccess();
    onClose();
  });

  const handleDelete = async () => {
    if (!couponId) return;
    const result = await deleteCoupon(couponId, { silentError: true });
    if (!result.ok) {
      throw new Error(result.error || t('deleteCoupon'));
    }
  };

  return (
    <DeleteDrawer
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={handleDelete}
      entityType={t('couponEntityType')}
      entityName={couponCode || tCommon('unknown')}
      entitySubText={t('deleteCouponSubText')}
      warningPoints={[
        t('deleteWarning1'),
        t('deleteWarning2'),
      ]}
      requireConfirmText={true}
    />
  );
}
