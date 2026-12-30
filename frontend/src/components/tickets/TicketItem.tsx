"use client";

import React, { useState } from "react";
import { CheckCircle2, Inbox, Loader2 } from 'lucide-react';
import { RowActionButton } from "@/components/ui/RowActionButton";
import { TicketStatusBadge } from "@/components/tickets/TicketStatusBadge";
import { TicketPriorityBadge } from "@/components/tickets/TicketPriorityBadge";
import { formatRelative, shortId } from "@/components/tickets/utils";
import type { TicketStatus } from "@/components/tickets/types";
import { useTranslations, useFormatter } from "next-intl";
import { useRouter } from "@/i18n/routing";

type Ticket = {
  id: string;
  title: string;
  status: string;
  priority?: string;
  category?: string;
  updatedAt: string;
  deletedByUser?: boolean;
  user?: { username?: string; email?: string; profilePicture?: string } | null
};

export default function TicketItem({ ticket: t, onAction }:{ ticket: Ticket; onAction: (action: 'close'|'resolve'|'delete'|'restore'|'reopen', id: string)=>Promise<void> | void }){
  const router = useRouter();
  const format = useFormatter();
  const [opening, setOpening] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const tr = useTranslations('Tickets');
  const tCommon = useTranslations('Common');

  const relativeTime = (() => {
    try {
      return format.relativeTime(new Date(t.updatedAt), { now: new Date() });
    } catch {
      return formatRelative(t.updatedAt);
    }
  })();

  const handleAction = async (action: 'close'|'resolve'|'delete'|'restore'|'reopen') => {
    if (busyAction) return;
    setBusyAction(action);
    try {
      await onAction(action, t.id);
    } finally {
      setBusyAction(null);
    }
  };

  const actionBtn = !t.deletedByUser ? (
    t.status === 'closed' || t.status === 'resolved' ? (
      <RowActionButton
        variant="default"
        onClick={(e) => {
          e.stopPropagation();
          handleAction('reopen');
        }}
        disabled={busyAction !== null}
        title={tr('reopenTicket')}
      >
        {busyAction === 'reopen' ? (
          <Loader2 size={15} className="animate-spin text-foreground/70" />
        ) : (
          <Inbox size={15} />
        )}
      </RowActionButton>
    ) : (
      <RowActionButton
        variant="default"
        onClick={(e) => {
          e.stopPropagation();
          handleAction('resolve');
        }}
        disabled={busyAction !== null}
        title={tr('resolve')}
      >
        {busyAction === 'resolve' ? (
          <Loader2 size={15} className="animate-spin text-foreground/70" />
        ) : (
          <CheckCircle2 size={15} />
        )}
      </RowActionButton>
    )
  ) : null;

  return (
    <div
      className={`group flex flex-col gap-3 px-4 py-4 sm:px-5 transition hover:bg-foreground/[0.015] md:grid md:grid-cols-[1.5fr_1fr_1fr_100px_80px_120px] md:gap-4 md:py-3.5 md:items-center ${opening ? 'opacity-70' : ''}`}
    >
      <div className="flex items-start justify-between gap-3 md:block md:min-w-0">
        <button
          type="button"
          onClick={() => {
            setOpening(true);
            router.push(`/tickets/${t.id}`);
          }}
          className="text-start min-w-0 flex-1 group/title"
        >
          <span className="block truncate font-mono text-xs text-fg-body group-hover/title:text-foreground transition-colors">
            {t.title}
          </span>
          <span className="block truncate font-mono text-[10px] text-fg-subtle mt-0.5">
            {shortId(t.id)}
          </span>
        </button>

        {actionBtn && (
          <div className="shrink-0 flex justify-end gap-1.5 md:hidden">
            {actionBtn}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-2 md:contents">
        <div className="min-w-0">
          <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint md:hidden">
            {tr('category')}
          </p>
          <div className="flex items-center gap-2 text-fg-muted text-xs">
            <span className="truncate capitalize">{t.category || tr('general')}</span>
          </div>
        </div>

        <div className="min-w-0">
          <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint md:hidden">
            {tr('updated')}
          </p>
          <div className="flex items-center gap-2 text-fg-muted text-xs">
            <span className="truncate tabular-nums">{relativeTime}</span>
          </div>
        </div>

        <div className="min-w-0">
          <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint md:hidden">
            {tCommon('status')}
          </p>
          <div>
            <TicketStatusBadge status={t.status as TicketStatus} />
          </div>
        </div>

        <div className="min-w-0">
          <p className="mb-0.5 text-[9px] uppercase tracking-[0.13em] text-fg-faint md:hidden">
            {tr('priority')}
          </p>
          <div>
            <TicketPriorityBadge priority={t.priority} />
          </div>
        </div>
      </div>

      <div className="hidden md:block min-w-0 md:text-end">
        <div className="flex md:justify-end gap-2">
          {actionBtn}
        </div>
      </div>
    </div>
  );
}
