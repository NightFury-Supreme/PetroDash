import { ShoppingCart } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function AdminShopHeader() {
  const t = useTranslations('AdminShop');
  return (
    <div className="flex items-center gap-3">
      <div className="flex shrink-0 items-center justify-center">
        <ShoppingCart className="w-6 h-6 sm:w-8 sm:h-8 text-foreground" />
      </div>
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground">{t('title')}</h1>
        <p className="text-fg-muted text-base sm:text-lg">{t('description')}</p>
      </div>
    </div>
  );
}
