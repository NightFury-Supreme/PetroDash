'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Coins, ArrowUpRight } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { Link } from '@/i18n/routing';
import { formatCoins, type BillingSummary, type CoinTransactionItem } from '@/utils/billing';

interface BillingUsagePanelProps {
  summary: BillingSummary | null;
  transactions: CoinTransactionItem[];
}

export function BillingUsagePanel({ summary, transactions }: BillingUsagePanelProps) {
  const t = useTranslations('Dashboard');
  const format = useFormatter();

  return (
    <div className="flex h-full flex-col justify-between p-5">
      <div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Coins size={14} className="text-fg-dim" />
            <h3 className="text-sm font-semibold text-foreground">{t('billing.panelTitle')}</h3>
          </div>
          <Link href="/shop" className="inline-flex items-center gap-1 text-xs font-medium text-[#FF5722] hover:underline">
            {t('billing.addCoins')} <ArrowUpRight size={12} />
          </Link>
        </div>
        <p className="mt-1 text-xs text-fg-dim">
          {t('billing.runningRateNote', { rate: formatCoins(summary?.activeRunningHourlyRate || 0) })}
        </p>

        <div className="mt-4 divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
          {transactions.length === 0 ? (
            <EmptyState icon={Coins} title={t('billing.noTransactions')} className="py-10" />
          ) : (
            transactions.slice(0, 5).map((tx) => {
              const positive = tx.amount >= 0;
              return (
                <div key={tx.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-fg-secondary">{tx.description || tx.type}</p>
                    <p className="text-[10px] text-fg-dim">{format.dateTime(new Date(tx.createdAt), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                  <span className={`shrink-0 font-mono font-medium ${positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-fg-secondary'}`}>
                    {positive ? '+' : ''}{formatCoins(tx.amount)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-foreground/[0.06] pt-3 text-xs text-fg-dim">
        <span>{t('billing.totalIfAllRunning')}</span>
        <span className="font-mono font-medium text-foreground">{formatCoins(summary?.totalHourlyRate || 0)} {t('billing.perHr')}</span>
      </div>
    </div>
  );
}
