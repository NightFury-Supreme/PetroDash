'use client';

import { useTranslations } from 'next-intl';
import { PayPalTab } from '@/components/admin/settings/tabs/PayPalTab';
import { RazorpayTab } from '@/components/admin/settings/tabs/RazorpayTab';

export function AdminBillingGatewaysTab() {
  const t = useTranslations('AdminBilling');

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{t('gateways.title')}</h2>
        <p className="mt-1 text-sm text-fg-dim">{t('gateways.subtitle')}</p>
      </div>

      <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06]">
        <PayPalTab embedded />
        <RazorpayTab embedded />
      </div>
    </div>
  );
}
