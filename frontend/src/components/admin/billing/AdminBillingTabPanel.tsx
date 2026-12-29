'use client';

import { useTranslations } from 'next-intl';
import { AdminBillingTabSkeleton } from '@/components/skeletons/admin/billing';
import { AdminBillingGatewaysTab } from './AdminBillingGatewaysTab';
import AdminShopTab from '@/components/admin/store/tabs/ShopTab';
import AdminPlansTab from '@/components/admin/store/tabs/PlansTab';
import AdminCouponsTab from '@/components/admin/store/tabs/CouponsTab';
import AdminLedgerTab from '@/components/admin/store/tabs/LedgerTab';
import { AdminBillingOverviewTab } from './AdminBillingOverviewTab';
import { AdminBillingRatesTab } from './AdminBillingRatesTab';
import { AdminBillingTopUpTab } from './AdminBillingTopUpTab';
import { AdminBillingBoundsTab } from './AdminBillingBoundsTab';
import { AdminBillingPlansTab } from './AdminBillingPlansTab';
import { AdminBillingRenewalTab } from './AdminBillingRenewalTab';
import { AdminBillingCurrenciesTab } from './AdminBillingCurrenciesTab';
import { AdminBillingSubscriptionsTab } from './AdminBillingSubscriptionsTab';
import type { AdminBillingOverview, BillingConfig } from '@/utils/billing';

export type BillingSection =
  | 'overview'
  | 'rates'
  | 'topup'
  | 'bounds'
  | 'planSettings'
  | 'renewal'
  | 'subscriptions'
  | 'plans'
  | 'shop'
  | 'coupons'
  | 'ledger'
  | 'currencies'
  | 'gateways';

interface AdminBillingTabPanelProps {
  loading: boolean;
  overview: AdminBillingOverview | null;
  billing: BillingConfig;
  currency: string;
  saving: boolean;
  isHourly: boolean;
  currentTab: BillingSection;
  onSavePatch: (patch: Record<string, unknown>, message: string) => Promise<boolean>;
  onReloadOverview: () => void;
}

export function AdminBillingTabPanel({
  loading,
  overview,
  billing,
  currency,
  saving,
  isHourly,
  currentTab,
  onSavePatch,
  onReloadOverview,
}: AdminBillingTabPanelProps) {
  const t = useTranslations('AdminBilling');

  if (loading && !overview) return <AdminBillingTabSkeleton tab={currentTab} />;
  if (currentTab === 'overview') {
    return (
      <AdminBillingOverviewTab
        overview={overview}
        billing={billing}
        currency={currency}
        saving={saving}
        onSwitchMode={(mode, convertExisting) =>
          onSavePatch(
            {
              mode,
              ratesPerHour: billing.ratesPerHour,
              limits: billing.limits,
              topUp: billing.topUp,
              plans: billing.plans,
              renewal: billing.renewal,
              convertExistingServers: convertExisting,
            },
            t('modeUpdated')
          )
        }
      />
    );
  }
  if (isHourly && currentTab === 'rates') {
    return <AdminBillingRatesTab billing={billing} saving={saving} onSave={(ratesPerHour) => onSavePatch({ ratesPerHour }, t('ratesUpdated'))} />;
  }
  if (isHourly && currentTab === 'topup') {
    return <AdminBillingTopUpTab billing={billing} currency={currency} saving={saving} onSave={(topUp) => onSavePatch({ topUp }, t('topUpUpdated'))} />;
  }
  if (isHourly && currentTab === 'bounds') {
    return <AdminBillingBoundsTab billing={billing} saving={saving} onSave={(limits) => onSavePatch({ limits }, t('boundsUpdated'))} />;
  }
  if (!isHourly && currentTab === 'planSettings') {
    return <AdminBillingPlansTab billing={billing} saving={saving} onSave={(plans) => onSavePatch({ plans }, t('plansUpdated'))} />;
  }
  if (!isHourly && currentTab === 'renewal') {
    return <AdminBillingRenewalTab billing={billing} saving={saving} onSave={(renewal) => onSavePatch({ renewal }, t('renewalUpdated'))} />;
  }
  if (!isHourly && currentTab === 'subscriptions') return <AdminBillingSubscriptionsTab />;
  if (!isHourly && currentTab === 'plans') return <AdminPlansTab />;
  if (!isHourly && currentTab === 'shop') return <AdminShopTab />;
  if (currentTab === 'coupons') return <AdminCouponsTab />;
  if (currentTab === 'ledger') return <AdminLedgerTab />;
  if (currentTab === 'currencies') return <AdminBillingCurrenciesTab onCurrencyChanged={onReloadOverview} />;
  if (currentTab === 'gateways') return <AdminBillingGatewaysTab />;
  return null;
}
