import { useState, useCallback, useSyncExternalStore } from 'react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useDashboard } from '@/hooks/dashboard';
import { useServerDelete } from '@/hooks/server';
import { MetricCard } from './MetricCard';
import { DashboardStatus } from './DashboardStatus';
import { ResourceUsagePanel } from './ResourceUsagePanel';
import { BillingUsagePanel } from './BillingUsagePanel';
import { ServersSection } from './ServersSection';
import { CreateServerDrawer } from '../server/CreateServerDrawer';
import { EditServerDrawer } from '../server/EditServerDrawer';
import { useBillingConfig, useBillingSummary } from '@/hooks/billing';
import { formatCoins, formatRunway } from '@/utils/billing';
import { getCachedUserSync, subscribeUser } from '@/utils/userCache';
import { Plus, RefreshCw, Server, Cpu, HardDrive, Database, Coins, Clock, Flame } from 'lucide-react';

export function DashboardContent() {
  const t = useTranslations('Dashboard');
  const tCommon = useTranslations('Common');
  const format = useFormatter();
  const locale = useLocale();
  const { servers, usage, resources, username: rawUsername, removeServer, loadDashboardData } = useDashboard();
  const { isHourly } = useBillingConfig();
  const { summary: billingSummary, transactions: billingTransactions, refresh: refreshBilling } = useBillingSummary(isHourly);
  const { deleteServer, deletingId } = useServerDelete(removeServer);
  const [showCreateDrawer, setShowCreateDrawer] = useState(false);
  const [editingServerId, setEditingServerId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const userCoins = useSyncExternalStore(subscribeUser, () => getCachedUserSync()?.coins, () => undefined);

  const username = rawUsername || tCommon('user');

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([loadDashboardData(), isHourly ? refreshBilling() : Promise.resolve()]);
    } finally {
      setTimeout(() => setRefreshing(false), 600);
    }
  }, [loadDashboardData, isHourly, refreshBilling]);

  const handleDelete = useCallback(async (serverId: string, serverName: string) => {
    const success = await deleteServer(serverId, serverName);
    if (!success) {
      throw new Error('ERR_SERVER_DELETE_FAILED');
    }
  }, [deleteServer]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4 mb-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-foreground tracking-tight break-words">{t('welcomeBack')} <span className="text-[#FF5722]">{username}</span></h1>
          <p className="text-fg-dim mt-1 text-sm">{t('subtitle')}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setShowCreateDrawer(true)}
            className="inline-flex h-8 sm:h-9 justify-center items-center gap-1.5 sm:gap-2 px-3 sm:px-4 rounded-md text-xs font-medium transition-colors bg-[#FF5722] text-white hover:bg-[#ff6939] whitespace-nowrap"
          >
            <Plus size={12} />
            {t('createServer')}
          </button>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            title={tCommon('refresh')}
            aria-label={tCommon('refresh')}
            className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-md border border-foreground/[0.06] bg-foreground/[0.02] text-foreground/40 hover:text-foreground hover:bg-foreground/[0.06] transition-colors disabled:opacity-50 shrink-0"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <section className="grid grid-cols-2 border-y border-foreground/[0.06] lg:grid-cols-4">
        {isHourly ? (
          <>
            <MetricCard
              title={t('billing.balance')}
              value={formatCoins(billingSummary?.coins || 0, locale)}
              subtitle={t('billing.coins')}
              bottomLabel={t('billing.hourlyServers')}
              bottomValue={String(billingSummary?.hourlyServerCount || 0)}
              icon={<Coins size={14} />}
            />
            <MetricCard
              title={t('billing.burnRate')}
              value={formatCoins(billingSummary?.activeRunningHourlyRate || 0, locale)}
              subtitle={t('billing.perHr')}
              bottomLabel={t('billing.totalIfAllRunning')}
              bottomValue={`${formatCoins(billingSummary?.totalHourlyRate || 0, locale)} ${t('billing.perHr')}`}
              icon={<Flame size={14} />}
            />
            <MetricCard
              title={t('billing.runway')}
              value={formatRunway(billingSummary?.estimatedRunwayHours)}
              subtitle={t('billing.remaining')}
              bottomLabel={t('billing.billingMode')}
              bottomValue={t('billing.payAsYouGo')}
              icon={<Clock size={14} />}
            />
            <MetricCard
              title={t('servers')}
              value={usage?.servers || 0}
              subtitle={t('servers')}
              bottomLabel={t('billing.running')}
              bottomValue={String(billingSummary?.runningServerCount ?? 0)}
              icon={<Server size={14} />}
            />
          </>
        ) : (
          <>
            <MetricCard
              title={t('servers')}
              value={format.number(usage?.servers || 0)}
              subtitle={t('servers')}
              bottomLabel={t('limit')}
              bottomValue={format.number(resources?.serverSlots || 0)}
              icon={<Server size={14} />}
            />
            <MetricCard
              title={t('cpu')}
              value={format.number(usage?.cpuPercent || 0)}
              subtitle={t('percent')}
              bottomLabel={t('limit')}
              bottomValue={`${format.number(resources?.cpuPercent || 0)}${t('percent')}`}
              icon={<Cpu size={14} />}
            />
            <MetricCard
              title={t('memory')}
              value={format.number(usage?.memoryMb || 0)}
              subtitle={t('mb')}
              bottomLabel={t('limit')}
              bottomValue={`${format.number(resources?.memoryMb || 0)} ${t('mb')}`}
              icon={<Database size={14} />}
            />
            <MetricCard
              title={t('disk')}
              value={format.number(usage?.diskMb || 0)}
              subtitle={t('mb')}
              bottomLabel={t('limit')}
              bottomValue={`${format.number(resources?.diskMb || 0)} ${t('mb')}`}
              icon={<HardDrive size={14} />}
            />
          </>
        )}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 border-b border-foreground/[0.06] divide-y divide-foreground/[0.06] lg:divide-y-0">
        <div className="lg:col-span-2 lg:border-e lg:border-foreground/[0.06]">
          <DashboardStatus />
        </div>
        <div className="lg:col-span-1">
          {isHourly ? (
            <BillingUsagePanel summary={billingSummary} transactions={billingTransactions} />
          ) : (
            <ResourceUsagePanel usage={usage} resources={resources} />
          )}
        </div>
      </section>

      <ServersSection
        servers={servers}
        onDelete={handleDelete}
        onEdit={(id) => setEditingServerId(id)}
        onRenewed={() => {
          void loadDashboardData({ forceUser: true });
        }}
        userCoins={userCoins}
        isHourly={isHourly}
        deleting={deletingId}
      />

      <CreateServerDrawer
        isOpen={showCreateDrawer}
        onClose={() => setShowCreateDrawer(false)}
        onUpdate={() => {
          setShowCreateDrawer(false);
          loadDashboardData();
        }}
      />

      <EditServerDrawer
        isOpen={Boolean(editingServerId)}
        serverId={editingServerId || ''}
        onClose={() => setEditingServerId(null)}
        onUpdate={() => {
          setEditingServerId(null);
          loadDashboardData();
        }}
      />
    </div>
  );
}
