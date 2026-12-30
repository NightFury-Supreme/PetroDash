import React, { useState } from 'react';
import { Drawer } from '@/components/ui/Drawer';
import { AlertTriangle, Loader2, Undo } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { LedgerItem } from '@/hooks/admin/ledger/useAdminLedger';

interface AdminRefundDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  payment: LedgerItem | null;
  isRefunding: boolean;
}

export function AdminRefundDrawer({
  isOpen,
  onClose,
  onConfirm,
  payment,
  isRefunding
}: AdminRefundDrawerProps) {
  const t = useTranslations('Admin.ledger');
  const tCommon = useTranslations('Common');
  
  const [confirmText, setConfirmText] = useState("");

  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setConfirmText("");
    }
  }

  const isConfirmDisabled = confirmText.trim().toUpperCase() !== "REFUND";

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={t('refundPayment')}
      subtitle={t('refundSubtitle')}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            onClick={onConfirm}
            disabled={isRefunding || isConfirmDisabled}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-all ${
              isRefunding || isConfirmDisabled
                ? "bg-surface-1 text-fg-faint cursor-not-allowed"
                : "bg-yellow-500 text-black hover:bg-yellow-600 shadow-sm"
            }`}
          >
            {isRefunding ? (
              <Loader2 size={14} className="animate-spin shrink-0" />
            ) : (
              <Undo size={14} className="shrink-0" />
            )}
            {t('refundPayment')}
          </button>
        </div>
      }
    >
      <div className="border-b border-foreground/[0.07] pb-6 mb-8 mt-2">
        <div className="flex flex-row items-center gap-5">
          <div className="flex-1 min-w-0">
            <h2 className="text-[16px] font-semibold text-fg-body truncate leading-snug">{t('orderId')}: {payment?.id || tCommon('unknown')}</h2>
            <div className="mt-1.5 flex flex-col gap-1">
              <span className="text-[11px] font-medium text-fg-dim">
                {t('refundAmount')}: <span className="text-fg-secondary font-semibold">{Number(payment?.amount || 0).toFixed(2)} {payment?.currency || 'USD'}</span>
              </span>
              <span className="text-[11px] font-medium text-fg-dim">
                {tCommon('user')}: <span className="text-fg-secondary font-semibold">{payment?.userId?.username || (payment ? tCommon('deletedUser') : tCommon('unknown'))}</span> <span className="text-fg-dim">({payment?.userId?.email || tCommon('na')})</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="border-s-2 border-yellow-500 ps-4 py-1 mb-6">
        <div className="flex items-center gap-2 text-yellow-500 mb-3">
          <AlertTriangle size={14} />
          <span className="text-xs font-bold uppercase tracking-wider">{t('beforeYouContinue')}</span>
        </div>
        <ul className="space-y-2">
          <li className="flex items-start gap-2.5 text-xs text-fg-muted">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-yellow-500" />
            <span>{t('customerReceivesMoneyBack')}</span>
          </li>
          <li className="flex items-start gap-2.5 text-xs text-fg-muted">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-yellow-500" />
            <span>{t('actionIrreversible')}</span>
          </li>
        </ul>
      </div>

      <div className="pt-6 border-t border-foreground/[0.06]">
        <label className="block text-[11px] font-medium uppercase tracking-[0.08em] text-fg-muted mb-2">
          {t.rich('typeRefundToConfirm', {
            refund: 'REFUND',
            confirm: (chunks) => <span className="text-foreground font-semibold">{chunks}</span>,
          })}
        </label>
        <div className="flex overflow-hidden rounded-lg border border-line-subtle bg-surface-4 focus-within:border-yellow-500 transition-colors">
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="REFUND"
            className="min-w-0 flex-1 bg-transparent px-3.5 py-3 text-sm text-foreground outline-none placeholder:text-fg-subtle"
          />
        </div>
      </div>
    </Drawer>
  );
}
