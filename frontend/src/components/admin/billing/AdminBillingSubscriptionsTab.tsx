'use client';

import { useState, useEffect, useCallback } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import {
  RefreshCw,
  Search,
  Pause,
  XCircle,
  AlertTriangle,
  CheckCircle2,
  X,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { extractApiErrorCode } from '@/utils/api/parseApiError';
import { useToast } from '@/components/ui/ToastProvider';
import { EmptyState } from '@/components/ui/EmptyState';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { AdminBillingSubscriptionsSkeleton } from '@/components/skeletons/admin/billing';
import { SubscriptionCancelDrawer } from '@/components/shop/SubscriptionCancelDrawer';
import {
  AdminBillingSubscriptionRow,
  SUBSCRIPTIONS_TABLE_COLS,
  type AdminSubRow,
} from './AdminBillingSubscriptionRow';

interface SubSummary {
  active: number;
  paused: number;
  pastDue: number;
  canceled: number;
}

interface PaginationState {
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export function AdminBillingSubscriptionsTab() {
  const t = useTranslations('AdminBilling');
  const tShop = useTranslations('Shop');
  const tCommon = useTranslations('Common');
  const tLedger = useTranslations('Admin.ledger');
  const tBackend = useTranslations('BackendErrors');
  const format = useFormatter();
  const { showError, showSuccess } = useToast();

  const [rows, setRows] = useState<AdminSubRow[]>([]);
  const [summary, setSummary] = useState<SubSummary>({ active: 0, paused: 0, pastDue: 0, canceled: 0 });
  const [pagination, setPagination] = useState<PaginationState>({ total: 0, page: 1, pageSize: 20, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [providerFilter, setProviderFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [actingId, setActingId] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<AdminSubRow | null>(null);

  const load = useCallback(async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: '20',
        status: statusFilter,
        provider: providerFilter,
        ...(search.trim() ? { q: search.trim() } : {}),
      });
      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/subscriptions?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}`, 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) throw new Error('ERR_LOAD');
      const data = await res.json();
      setRows(Array.isArray(data?.data) ? data.data : []);
      if (data?.summary) setSummary(data.summary);
      if (data?.pagination) setPagination(data.pagination);
    } catch {
      showError(t('subscriptions.loadError'));
    } finally {
      setLoading(false);
      setInitialLoaded(true);
    }
  }, [page, providerFilter, search, showError, statusFilter, t]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 200);
    return () => clearTimeout(timer);
  }, [load]);

  const act = async (sub: AdminSubRow, action: 'pause' | 'resume' | 'cancel') => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    if (!token) return;
    setActingId(sub.id);
    try {
      const res = await fetchWithRetry(`${process.env.NEXT_PUBLIC_API_BASE || ''}/api/admin/subscriptions/${encodeURIComponent(sub.id)}/${action}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const code = extractApiErrorCode(data, '');
        showError(code && tBackend.has(code) ? tBackend(code) : tShop('subscription.actionFailed'));
        return;
      }
      showSuccess(tShop(`subscription.${action}Success`));
      if (action === 'cancel') setConfirmCancel(null);
      await load();
    } finally {
      setActingId(null);
    }
  };

  if (!initialLoaded && loading) {
    return <AdminBillingSubscriptionsSkeleton />;
  }

  const startItem = pagination.total > 0 ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const endItem = Math.min(pagination.page * pagination.pageSize, pagination.total);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{t('subscriptions.title')}</h2>
        <p className="mt-1 text-sm text-fg-dim">{t('subscriptions.subtitle')}</p>
      </div>

      <section className="grid grid-cols-2 border-y border-foreground/[0.06] lg:grid-cols-4">
        <KpiCell icon={CheckCircle2} label={t('subscriptions.kpiActive')} value={format.number(summary.active)} />
        <KpiCell icon={Pause} label={t('subscriptions.kpiPaused')} value={format.number(summary.paused)} />
        <KpiCell icon={AlertTriangle} label={t('subscriptions.kpiPastDue')} value={format.number(summary.pastDue)} />
        <KpiCell icon={XCircle} label={t('subscriptions.kpiCanceled')} value={format.number(summary.canceled)} />
      </section>

      <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:gap-[10px]">
        <div className="relative flex h-[42px] w-full shrink-0 sm:flex-1 sm:shrink items-center gap-[10px] rounded-[7px] border border-line-subtle bg-surface-1 px-[13px] text-fg-faint transition-colors focus-within:border-line-focus focus-within:bg-surface-3">
          <Search size={15} />
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder={t('subscriptions.searchPlaceholder')}
            className="w-full min-w-0 border-0 bg-transparent text-xs text-fg-secondary outline-none placeholder:text-fg-faint"
          />
          {search && (
            <button
              type="button"
              onClick={() => { setSearch(''); setPage(1); }}
              aria-label={tCommon('clearSearch')}
              className="flex h-[23px] w-[23px] shrink-0 items-center justify-center rounded-[5px] text-fg-subtle transition-colors hover:bg-surface-card hover:text-fg-body"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="flex-1 min-w-0 sm:flex-none sm:w-[160px]">
            <SelectDropdown
              value={statusFilter}
              onChange={(v) => { setStatusFilter(v); setPage(1); }}
              options={[
                { value: 'all', label: t('subscriptions.allStatuses') },
                { value: 'active', label: tShop('subscription.status.active') },
                { value: 'paused', label: tShop('subscription.status.paused') },
                { value: 'past_due', label: tShop('subscription.status.past_due') },
                { value: 'canceled', label: tShop('subscription.status.canceled') },
                { value: 'incomplete', label: tShop('subscription.status.incomplete') },
                { value: 'expired', label: tShop('subscription.status.expired') },
              ]}
              buttonClassName="h-[42px] text-xs bg-surface-1 border border-line-subtle text-fg-dim hover:text-fg-secondary hover:bg-surface-3 hover:border-line-focus transition-colors"
              menuClassName="bg-surface-1 border border-line-subtle"
              renderSelected={(opt) => (
                <div className="flex items-center gap-1.5 truncate">
                  <SlidersHorizontal size={13} className="shrink-0 text-fg-dim" />
                  <span className="truncate">{opt?.label}</span>
                </div>
              )}
            />
          </div>
          <div className="flex-1 min-w-0 sm:flex-none sm:w-[150px]">
            <SelectDropdown
              value={providerFilter}
              onChange={(v) => { setProviderFilter(v); setPage(1); }}
              options={[
                { value: 'all', label: t('subscriptions.allProviders') },
                { value: 'paypal', label: tShop('paypal') },
                { value: 'razorpay', label: tShop('razorpay') },
              ]}
              buttonClassName="h-[42px] text-xs bg-surface-1 border border-line-subtle text-fg-dim hover:text-fg-secondary hover:bg-surface-3 hover:border-line-focus transition-colors"
              menuClassName="bg-surface-1 border border-line-subtle"
            />
          </div>
        </div>
      </div>

      <div className={`w-full transition-opacity duration-200 ${loading ? 'opacity-65' : 'opacity-100'}`}>
        <div className={`hidden gap-4 lg:grid ${SUBSCRIPTIONS_TABLE_COLS} border-b border-foreground/[0.06] px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/30`}>
          <span>{t('subscriptions.colSubscription')}</span>
          <span>{tCommon('user')}</span>
          <span>{tCommon('plan')}</span>
          <span>{tLedger('provider')}</span>
          <span>{tLedger('amount')}</span>
          <span>{tCommon('status')}</span>
          <span className="text-end">{tCommon('action')}</span>
        </div>

        <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] lg:border-t-0">
          {rows.length === 0 ? (
            <EmptyState icon={RefreshCw} title={t('subscriptions.empty')} />
          ) : (
            rows.map((sub) => (
              <AdminBillingSubscriptionRow
                key={sub.id}
                sub={sub}
                busy={actingId === sub.id}
                onAction={(target, action) => void act(target, action)}
                onRequestCancel={setConfirmCancel}
              />
            ))
          )}
        </div>
      </div>

      {pagination.pages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <p className="text-[11px] tabular-nums text-fg-faint">
            {tCommon('showing')} {format.number(startItem)} - {format.number(endItem)} {tCommon('of')} {format.number(pagination.total)}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((c) => Math.max(1, c - 1))}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-foreground/[0.08] text-fg-dim transition hover:bg-foreground/[0.04] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
              aria-label={tCommon('previousPage')}
            >
              <ChevronLeft size={14} className="rtl:rotate-180" />
            </button>
            <span className="px-2 text-xs font-medium tabular-nums text-fg-secondary">
              {format.number(pagination.page)} <span className="mx-1 text-fg-faint">/</span> {format.number(pagination.pages)}
            </span>
            <button
              type="button"
              disabled={pagination.page >= pagination.pages || loading}
              onClick={() => setPage((c) => Math.min(pagination.pages, c + 1))}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-foreground/[0.08] text-fg-dim transition hover:bg-foreground/[0.04] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
              aria-label={tCommon('nextPage')}
            >
              <ChevronRight size={14} className="rtl:rotate-180" />
            </button>
          </div>
        </div>
      )}

      <SubscriptionCancelDrawer
        subscription={confirmCancel ? { id: confirmCancel.id, provider: confirmCancel.provider, providerSubscriptionId: confirmCancel.providerSubscriptionId, billingCycle: confirmCancel.billingCycle, amount: confirmCancel.amount, currency: confirmCancel.currency, currentPeriodEnd: confirmCancel.currentPeriodEnd, planName: confirmCancel.plan?.name, username: confirmCancel.user?.username } : null}
        submitting={Boolean(confirmCancel && actingId === confirmCancel.id)}
        warningMessage={confirmCancel ? t('subscriptions.cancelBody', { user: confirmCancel.user?.username || tCommon('deletedUser'), plan: confirmCancel.plan?.name || tShop('plan') }) : undefined}
        onClose={() => setConfirmCancel(null)}
        onConfirm={() => confirmCancel && void act(confirmCancel, 'cancel')}
      />
    </div>
  );
}

function KpiCell({ icon: Icon, label, value }: { icon: typeof CheckCircle2; label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 border-b border-foreground/[0.06] px-3.5 py-3.5 odd:border-e [&:nth-last-child(-n+2)]:border-b-0 sm:px-5 sm:py-4 lg:border-b-0 lg:border-e lg:last:border-e-0">
      <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-fg-dim truncate">
        <Icon size={12} className="shrink-0" /> <span className="truncate">{label}</span>
      </span>
      <span className="truncate text-base sm:text-lg font-semibold tabular-nums text-foreground">{value}</span>
    </div>
  );
}
