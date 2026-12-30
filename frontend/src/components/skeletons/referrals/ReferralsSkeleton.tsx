'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Users, Coins, CheckCircle2, Pencil } from 'lucide-react';
import { SummaryItem } from '@/components/referrals/SummaryItem';
import { ReferredUsersTableSkeleton } from './ReferredUsersTableSkeleton';

export default function ReferralsSkeleton() {
  const t = useTranslations('Referrals');

  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen text-foreground" aria-busy="true" aria-live="polite">
      <div className="flex flex-col h-full space-y-6">
        <header>
          <div className="min-w-0">
            <div className="h-8 w-32 max-w-full bg-surface-strong animate-pulse rounded mb-2" />
            <div className="h-4 w-64 max-w-full bg-surface-card animate-pulse rounded" />
          </div>
        </header>

        <section className="grid grid-cols-1 divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] sm:grid-cols-3 sm:divide-y-0">
          <SummaryItem icon={<Users size={16} />} label={t('usersReferred')} value={0} suffix={t('suffixUsers')} loading={true} />
          <SummaryItem icon={<Coins size={16} />} label={t('coinsEarned')} value={0} suffix={t('suffixCoins')} loading={true} />
          <SummaryItem icon={<CheckCircle2 size={16} />} label={t('successful')} value={0} suffix={t('suffixRewards')} loading={true} />
        </section>

        <section>
          <div className="mb-3">
            <div className="h-3 w-28 max-w-full bg-surface-card animate-pulse rounded mb-2" />
            <div className="h-3.5 w-48 max-w-full bg-surface-strong animate-pulse rounded" />
          </div>

          <div className="flex overflow-hidden rounded-lg border border-foreground/[0.06] bg-surface-2">
            <div className="flex h-11 sm:h-12 flex-1 min-w-0 items-center px-3 sm:px-4">
              <div className="h-4 w-64 max-w-full rounded bg-surface-strong animate-pulse" />
            </div>
            <div className="flex h-11 sm:h-12 w-20 shrink-0 items-center justify-center border-s border-foreground/[0.06]">
              <div className="h-3.5 w-10 rounded bg-surface-card animate-pulse" />
            </div>
          </div>
        </section>

        <section className="border-t border-foreground/[0.06] pt-6 sm:pt-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
            <div className="flex min-w-0 items-start gap-3">
              <Pencil size={15} className="mt-0.5 shrink-0 text-fg-faint" aria-hidden="true" />

              <div className="min-w-0 flex-1">
                <div className="h-4 w-36 max-w-full bg-surface-strong animate-pulse rounded mb-2" />
                <div className="h-3 w-64 max-w-full rounded bg-surface-card animate-pulse" />
              </div>
            </div>

            <div className="h-8 w-24 sm:h-9 shrink-0 self-start sm:self-auto rounded-md border border-foreground/[0.06] bg-surface animate-pulse" />
          </div>
        </section>

        <section>
          <div className="mb-4 sm:mb-5 flex items-end justify-between border-t border-foreground/[0.06] pt-6 sm:pt-7">
            <div className="min-w-0">
              <div className="h-5 w-32 max-w-full bg-surface-strong animate-pulse rounded mb-2" />
              <div className="h-3 w-48 max-w-full bg-surface-card animate-pulse rounded" />
            </div>
          </div>

          <div className="hidden gap-4 grid-cols-[minmax(260px,1fr)_180px_140px] items-center border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 md:grid">
            <div className="h-2.5 w-12 bg-surface-card animate-pulse rounded" />
            <div className="h-2.5 w-12 bg-surface-card animate-pulse rounded" />
            <div className="flex justify-end">
              <div className="h-2.5 w-12 bg-surface-card animate-pulse rounded" />
            </div>
          </div>

          <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
            <ReferredUsersTableSkeleton rows={5} />
          </div>
        </section>
      </div>
    </div>
  );
}
