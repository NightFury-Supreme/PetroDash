'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { Coins } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatCoins, type CoinTransactionItem } from '@/utils/billing';

interface CreditTopUpActivityProps {
  transactions: CoinTransactionItem[];
}

export function CreditTopUpActivity({ transactions }: CreditTopUpActivityProps) {
  const t = useTranslations('Shop');
  const tDashboard = useTranslations('Dashboard');
  const format = useFormatter();
  const locale = useLocale();

  return (
    <section>
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-foreground">{t('creditTopUp.recentActivity')}</h2>
        <p className="mt-1 text-xs text-fg-faint">{t('creditTopUp.recentActivityDesc')}</p>
      </div>

      <div className="w-full">
        <div className="hidden grid-cols-[2fr_1.2fr_1fr_1fr] gap-4 border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/25 md:grid">
          <span>{t('creditTopUp.colActivity')}</span>
          <span>{t('creditTopUp.colDate')}</span>
          <span className="text-end">{t('creditTopUp.colAmount')}</span>
          <span className="text-end">{t('creditTopUp.colBalance')}</span>
        </div>

        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
          {transactions.length === 0 ? (
            <EmptyState icon={Coins} title={t('creditTopUp.noTransactions')} />
          ) : (
            transactions.map((tx) => {
              const positive = tx.amount >= 0;
              const dateLabel = format.dateTime(new Date(tx.createdAt), {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });
              return (
                <div
                  key={tx.id}
                  className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5 sm:py-4 text-sm transition hover:bg-foreground/[0.015] md:grid md:grid-cols-[2fr_1.2fr_1fr_1fr] md:gap-4 md:items-center"
                >
                  <div className="flex min-w-0 items-start gap-2.5 md:items-center">
                    <Coins size={14} strokeWidth={1.5} className="mt-0.5 shrink-0 text-fg-dim md:mt-0" />
                    <div className="min-w-0">
                      <span className="block truncate text-xs font-medium text-fg-body">
                        {tx.description || tx.type}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-fg-dim tabular-nums md:hidden">
                        {dateLabel}
                      </span>
                    </div>
                  </div>
                  <div className="hidden md:block text-xs text-fg-dim tabular-nums">
                    {dateLabel}
                  </div>
                  <div className="shrink-0 text-end md:contents">
                    <div className={`tabular-nums text-xs font-medium md:text-end whitespace-nowrap ${positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-fg-secondary'}`}>
                      {positive ? '+' : ''}{formatCoins(tx.amount, locale)} {tDashboard('billing.coins')}
                    </div>
                    <div className="mt-0.5 tabular-nums text-[11px] text-fg-dim md:mt-0 md:text-xs md:text-end whitespace-nowrap">
                      {formatCoins(tx.balanceAfter, locale)} {tDashboard('billing.coins')}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
