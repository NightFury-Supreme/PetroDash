"use client";

import React from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";

export default function TicketsHeader({
  title,
  description,
  loading: _loading,
  onRefresh: _onRefresh,
  onNew
}: {
  title?: string;
  description?: string;
  loading?: boolean;
  onRefresh?: () => void;
  onNew?: () => void;
}) {
  const t = useTranslations('Tickets');
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold text-[#FF5722] tracking-tight">{title || t('supportTickets')}</h1>
        <p className="mt-1 text-sm text-fg-dim">{description || t('manageTicketsDesc')}</p>
      </div>
      {onNew && (
        <button
          type="button"
          onClick={onNew}
          className="self-start sm:self-auto shrink-0 inline-flex h-8 items-center gap-2 whitespace-nowrap px-3 rounded-md text-xs font-medium transition-colors bg-[#FF5722] text-white hover:bg-[#ff6939]"
        >
          <Plus size={12} />
          <span>{t('createTicket')}</span>
        </button>
      )}
    </div>
  );
}
