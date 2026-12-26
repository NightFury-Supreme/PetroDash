import { useTranslations } from 'next-intl';
import { ReceiptText } from 'lucide-react';

export function AdminLedgerHeader() {
  const t = useTranslations('Admin.ledger');

  return (
    <div className="flex items-center gap-3">
      <div className="flex shrink-0 items-center justify-center">
        <ReceiptText className="text-foreground w-6 h-6 sm:w-8 sm:h-8" />
      </div>
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground">{t('headerTitle')}</h1>
        <p className="text-fg-muted text-base sm:text-lg">{t('headerSubtitle')}</p>
      </div>
    </div>
  );
}



