import { ShoppingCart } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function AdminShopHeader() {
  const t = useTranslations('AdminShop');
  return (
    <div className="flex items-center gap-3">
      <div className="w-12 h-12 sm:w-16 sm:h-16 bg-surface rounded-2xl flex items-center justify-center shadow-lg">
        <ShoppingCart className="w-6 h-6 sm:w-8 sm:h-8 text-foreground" />
      </div>
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground">{t('title')}</h1>
        <p className="text-fg-muted text-base sm:text-lg">{t('description')}</p>
      </div>
    </div>
  );
}
