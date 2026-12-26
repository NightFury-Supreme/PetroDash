'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import {
  LayoutGrid,
  Gauge,
  Wallet,
  SlidersHorizontal,
  Layers,
  ShoppingCart,
  Crown,
  Tag,
  Receipt,
  RefreshCw,
} from 'lucide-react';
import {
  AdminBillingSidebarSkeleton,
  AdminBillingTabSkeleton,
} from '@/components/skeletons/admin/billing';
import { SideItem, PayPalIcon } from '@/components/admin/settings/Shared';
import { PayPalTab } from '@/components/admin/settings/tabs/PayPalTab';
import AdminShopTab from '@/components/admin/store/tabs/ShopTab';
import AdminPlansTab from '@/components/admin/store/tabs/PlansTab';
import AdminCouponsTab from '@/components/admin/store/tabs/CouponsTab';
import AdminLedgerTab from '@/components/admin/store/tabs/LedgerTab';
import { useToast } from '@/components/ui/ToastProvider';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { clearBillingConfigCache, setCachedBillingMode, useCachedBillingMode } from '@/hooks/billing/useBillingConfig';
import {
  DEFAULT_BILLING_CONFIG,
  type AdminBillingOverview,
  type BillingConfig,
} from '@/utils/billing';
import { AdminBillingOverviewTab } from './AdminBillingOverviewTab';
import { AdminBillingRatesTab } from './AdminBillingRatesTab';
import { AdminBillingTopUpTab } from './AdminBillingTopUpTab';
import { AdminBillingBoundsTab } from './AdminBillingBoundsTab';
import { AdminBillingPlansTab } from './AdminBillingPlansTab';
import { AdminBillingRenewalTab } from './AdminBillingRenewalTab';

type BillingSection =
  | 'overview'
  | 'rates'
  | 'topup'
  | 'bounds'
  | 'planSettings'
  | 'renewal'
  | 'plans'
  | 'shop'
  | 'coupons'
  | 'ledger'
  | 'paypal';

export function AdminBillingPageContent() {
  const t = useTranslations('AdminBilling');
  const tStore = useTranslations('admin.store');
  const tSettings = useTranslations('AdminSettings');
  const tErrorBackend = useTranslations('BackendErrors');
  const { showError, showSuccess } = useToast();

  const [activeTab, setActiveTab] = useState<BillingSection>('overview');
  const [overview, setOverview] = useState<AdminBillingOverview | null>(null);
  const [billing, setBilling] = useState<BillingConfig>(DEFAULT_BILLING_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const cachedBillingMode = useCachedBillingMode();

  const fetchOverviewData = useCallback(async (token: string) => {
    const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/billing/overview`, {
      headers: { Authorization: `Bearer ${token}`, 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) throw new Error('ERR_BILLING_LOAD_FAILED');
    return (await res.json()) as AdminBillingOverview;
  }, []);

  const applyOverview = useCallback((data: AdminBillingOverview) => {
    setOverview(data);
    const resolved = { ...DEFAULT_BILLING_CONFIG, ...data.billing, currency: data.currency };
    setBilling(resolved);
    setCachedBillingMode(resolved.mode);
  }, []);

  const loadOverview = useCallback(async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return;
    setLoading(true);
    try {
      applyOverview(await fetchOverviewData(token));
    } catch {
      showError(t('loadError'));
    } finally {
      setLoading(false);
    }
  }, [applyOverview, fetchOverviewData, showError, t]);

  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return;
    let active = true;
    fetchOverviewData(token)
      .then((data) => {
        if (active) applyOverview(data);
      })
      .catch(() => {
        if (active) showError(t('loadError'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyOverview, fetchOverviewData, showError, t]);

  const effectiveMode = overview ? billing.mode : (cachedBillingMode ?? null);
  const isHourly = effectiveMode === 'hourly';

  const visibleTabs = useMemo<Array<{ key: BillingSection; label: string; icon: React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }> }>>(() => {
    const common = [
      { key: 'coupons' as BillingSection, label: tStore('sidebar.coupons'), icon: Tag },
      { key: 'ledger' as BillingSection, label: tStore('sidebar.ledger'), icon: Receipt },
      { key: 'paypal' as BillingSection, label: tSettings('paypal'), icon: PayPalIcon },
    ];
    if (isHourly) {
      return [
        { key: 'overview', label: t('tabs.overview'), icon: LayoutGrid },
        { key: 'rates', label: t('tabs.rates'), icon: Gauge },
        { key: 'topup', label: t('tabs.topup'), icon: Wallet },
        { key: 'bounds', label: t('tabs.bounds'), icon: SlidersHorizontal },
        ...common,
      ];
    }
    return [
      { key: 'overview', label: t('tabs.overview'), icon: LayoutGrid },
      { key: 'planSettings', label: t('tabs.plans'), icon: Layers },
      { key: 'renewal', label: t('tabs.renewal'), icon: RefreshCw },
      { key: 'plans', label: tStore('sidebar.plans'), icon: Crown },
      { key: 'shop', label: tStore('sidebar.shop'), icon: ShoppingCart },
      ...common,
    ];
  }, [isHourly, t, tStore, tSettings]);

  const currentTab: BillingSection = visibleTabs.some((tab) => tab.key === activeTab) ? activeTab : 'overview';
  const overviewCurrency = overview?.currency;

  const saveBillingPatch = useCallback(async (patch: Record<string, unknown>, message: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return false;
    setSaving(true);
    try {
      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/billing/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ billing: patch }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const code = extractApiErrorCode(data, '');
        showError(code && tErrorBackend.has(code) ? tErrorBackend(code) : (code || t('saveError')));
        return false;
      }
      if (data?.billing) {
        const nextBilling = { ...DEFAULT_BILLING_CONFIG, ...data.billing, currency: overviewCurrency || 'USD' };
        setBilling(nextBilling);
        clearBillingConfigCache();
        setCachedBillingMode(nextBilling.mode);
      } else {
        clearBillingConfigCache();
      }
      window.dispatchEvent(new CustomEvent('billing:update'));
      showSuccess(message);
      await loadOverview();
      return true;
    } catch {
      showError(t('saveError'));
      return false;
    } finally {
      setSaving(false);
    }
  }, [loadOverview, overviewCurrency, showError, showSuccess, t, tErrorBackend]);

  const currency = overview?.currency || billing.currency || 'USD';

  return (
    <div className="min-h-screen bg-background p-4 sm:p-6 text-foreground">
      <div className="space-y-6">
        <header>
          <h1 className="text-2xl font-bold tracking-tight text-[#FF5722]">{t('title')}</h1>
          <p className="mt-1 text-sm text-fg-dim">{t('subtitle')}</p>
        </header>

        <div className="flex flex-col items-start gap-8 lg:flex-row">
          {loading && !overview && effectiveMode === null ? (
            <AdminBillingSidebarSkeleton />
          ) : (
            <aside className="w-full shrink-0 pt-1 lg:w-48">
              <div className="sticky top-6">
                <p className="mb-4 text-[11px] font-medium uppercase tracking-widest text-fg-faint">{t('sidebarTitle')}</p>
                <nav className="flex flex-col gap-1">
                  {visibleTabs.map((item) => (
                    <SideItem
                      key={item.key}
                      icon={item.icon}
                      label={item.label}
                      active={currentTab === item.key}
                      onClick={() => setActiveTab(item.key)}
                    />
                  ))}
                </nav>
              </div>
            </aside>
          )}

          <div className="w-full min-w-0 flex-1 space-y-6">
            {loading && !overview ? (
              <AdminBillingTabSkeleton tab={currentTab} />
            ) : currentTab === 'overview' ? (
              <AdminBillingOverviewTab
                overview={overview}
                billing={billing}
                currency={currency}
                saving={saving}
                onSwitchMode={(mode, convertExisting) =>
                  saveBillingPatch(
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
            ) : isHourly && currentTab === 'rates' ? (
              <AdminBillingRatesTab
                billing={billing}
                saving={saving}
                onSave={(ratesPerHour) => saveBillingPatch({ ratesPerHour }, t('ratesUpdated'))}
              />
            ) : isHourly && currentTab === 'topup' ? (
              <AdminBillingTopUpTab
                billing={billing}
                currency={currency}
                saving={saving}
                onSave={(topUp) => saveBillingPatch({ topUp }, t('topUpUpdated'))}
              />
            ) : isHourly && currentTab === 'bounds' ? (
              <AdminBillingBoundsTab
                billing={billing}
                saving={saving}
                onSave={(limits) => saveBillingPatch({ limits }, t('boundsUpdated'))}
              />
            ) : !isHourly && currentTab === 'planSettings' ? (
              <AdminBillingPlansTab
                billing={billing}
                saving={saving}
                onSave={(plans) => saveBillingPatch({ plans }, t('plansUpdated'))}
              />
            ) : !isHourly && currentTab === 'renewal' ? (
              <AdminBillingRenewalTab
                billing={billing}
                saving={saving}
                onSave={(renewal) => saveBillingPatch({ renewal }, t('renewalUpdated'))}
              />
            ) : !isHourly && currentTab === 'plans' ? (
              <AdminPlansTab />
            ) : !isHourly && currentTab === 'shop' ? (
              <AdminShopTab />
            ) : currentTab === 'coupons' ? (
              <AdminCouponsTab />
            ) : currentTab === 'ledger' ? (
              <AdminLedgerTab />
            ) : currentTab === 'paypal' ? (
              <PayPalTab />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
