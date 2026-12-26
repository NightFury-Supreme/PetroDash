"use client";

import React from 'react';
import { AlertTriangle, Check, Download, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Drawer } from '@/components/ui/Drawer';

interface UpdateConfirmDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  currentVersion: string;
  targetVersion: string;
  isApplying: boolean;
  workerOnline: boolean;
}

export function UpdateConfirmDrawer({
  isOpen,
  onClose,
  onConfirm,
  currentVersion,
  targetVersion,
  isApplying,
  workerOnline,
}: UpdateConfirmDrawerProps) {
  const t = useTranslations('AdminUpdates');
  const tCommon = useTranslations('Common');

  const points = [
    t('confirmUpdatePointKeep'),
    t('confirmUpdatePointOffline'),
    t('confirmUpdatePointProgress'),
  ];

  return (
    <Drawer
      isOpen={isOpen}
      onClose={() => {
        if (!isApplying) onClose();
      }}
      closeOnEscape={!isApplying}
      title={t('confirmUpdateTitle', { version: targetVersion })}
      subtitle={t('confirmUpdateSubtitle')}
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isApplying}
            className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-fg-dim transition-colors hover:bg-surface-4 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            {tCommon('cancel')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isApplying || !workerOnline}
            title={!workerOnline ? t('workerUnavailable') : undefined}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF5722] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#E64D1F] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isApplying ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            {t('confirmUpdate')}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-8 font-sans">
        <section className="border-b border-foreground/[0.07] pb-5">
          <div className="flex items-center gap-3">
            <Download size={18} strokeWidth={1.75} className="shrink-0 text-fg-secondary" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-fg-body">
                PteroDash v{targetVersion}
              </h2>
              <p className="mt-0.5 text-[11px] leading-relaxed text-fg-dim">
                {t('confirmUpdateIntro', { version: targetVersion })}
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
              {t('confirmUpdateSummary')}
            </p>
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-fg-subtle">{t('confirmUpdateCurrent')}</span>
                <span className="font-mono font-medium text-fg-secondary">v{currentVersion}</span>
              </div>
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-fg-subtle">{t('confirmUpdateTarget')}</span>
                <span className="font-mono font-semibold text-foreground">v{targetVersion}</span>
              </div>
            </div>
          </div>

          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
              {t('confirmUpdateHeading')}
            </p>
            <ul className="mt-3 space-y-2 text-[13px] text-fg-secondary">
              {points.map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <Check size={13} className="mt-1 shrink-0 text-fg-dim" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-start gap-2 text-fg-faint">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500/80" />
            <p className="text-[11px] leading-relaxed">{t('confirmUpdateNote')}</p>
          </div>
        </section>
      </div>
    </Drawer>
  );
}
