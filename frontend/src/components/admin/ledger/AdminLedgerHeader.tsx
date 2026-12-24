import { useTranslations } from 'next-intl';
import { ReceiptText } from 'lucide-react';

export function AdminLedgerHeader() {
  const t = useTranslations('Admin.ledger');

  return (
    <div className="flex items-center gap-3">
      <div className="w-12 h-12 sm:w-16 sm:h-16 bg-surface rounded-2xl flex items-center justify-center shadow-lg">
        <ReceiptText className="text-foreground w-6 h-6 sm:w-8 sm:h-8" />
      </div>
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground">{t('headerTitle')}</h1>
        <p className="text-fg-muted text-base sm:text-lg">{t('headerSubtitle')}</p>
      </div>
    </div>
  );
}



