import { useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { useFormatter, useTranslations } from 'next-intl';
import { useDashboard } from '@/hooks/dashboard';
import { useServerDelete } from '@/hooks/server';
import { MetricCard } from './MetricCard';
import { DashboardStatus } from './DashboardStatus';
import { ResourceUsagePanel } from './ResourceUsagePanel';
import { BillingUsagePanel } from './BillingUsagePanel';
import { ServersSection } from './ServersSection';
import { useBillingConfig, useBillingSummary } from '@/hooks/billing';
import { formatCoins, formatRunway } from '@/utils/billing';
import { getCachedUserSync, fetchCurrentUser } from '@/utils/userCache';
import { Plus, RefreshCw, Server, Cpu, HardDrive, Database, Coins, Clock, Flame } from 'lucide-react';

const CreateServerDrawer = dynamic(
  () => import('../server/CreateServerDrawer').then((mod) => mod.CreateServerDrawer),
  { ssr: false }
);

const EditServerDrawer = dynamic(
  () => import('../server/EditServerDrawer').then((mod) => mod.EditServerDrawer),
  { ssr: false }
);

export function DashboardContent() {
  const t = useTranslations('Dashboard');
  const tCommon = useTranslations('Common');
  const format = useFormatter();
  const { servers, usage, resources, username: rawUsername, removeServer, loadDashboardData } = useDashboard();
  const { isHourly } = useBillingConfig();
  const { summary: billingSummary, transactions: billingTransactions, refresh: refreshBilling } = useBillingSummary(isHourly);
  const { deleteServer, deletingId } = useServerDelete(removeServer);
  const [showCreateDrawer, setShowCreateDrawer] = useState(false);
  const [editingServerId, setEditingServerId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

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
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-foreground tracking-tight break-words">{t('welcomeBack')} <span className="text-[#FF5722]">{username}</span></h1>
          <p className="text-fg-dim mt-1 text-sm">{t('subtitle')}</p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowCreateDrawer(true)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-colors bg-[#FF5722] text-white hover:bg-[#ff6939]"
          >
            <Plus size={12} />
            {t('createServer')}
          </button>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            title={tCommon('refresh')}
            className="flex items-center justify-center w-[30px] h-[30px] rounded-md border border-foreground/[0.06] bg-foreground/[0.02] text-foreground/40 hover:text-foreground hover:bg-foreground/[0.06] transition-colors disabled:opacity-50"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <section className="grid grid-cols-1 border-y border-foreground/[0.06] divide-y divide-foreground/[0.06] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
        {isHourly ? (
          <>
            <MetricCard
              title={t('billing.balance')}
              value={formatCoins(billingSummary?.coins || 0)}
              subtitle={t('billing.coins')}
              bottomLabel={t('billing.hourlyServers')}
              bottomValue={String(billingSummary?.hourlyServerCount || 0)}
              icon={<Coins size={14} />}
            />
            <MetricCard
              title={t('billing.burnRate')}
              value={formatCoins(billingSummary?.activeRunningHourlyRate || 0)}
              subtitle={t('billing.perHr')}
              bottomLabel={t('billing.totalIfAllRunning')}
              bottomValue={`${formatCoins(billingSummary?.totalHourlyRate || 0)} ${t('billing.perHr')}`}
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
              value={usage?.servers || 0}
              subtitle={t('servers')}
              bottomLabel={t('limit')}
              bottomValue={resources?.serverSlots?.toString() || '0'}
              icon={<Server size={14} />}
            />
            <MetricCard
              title={t('cpu')}
              value={`${usage?.cpuPercent || 0}`}
              subtitle={t('percent')}
              bottomLabel={t('limit')}
              bottomValue={`${resources?.cpuPercent || 0}${t('percent')}`}
              icon={<Cpu size={14} />}
            />
            <MetricCard
              title={t('memory')}
              value={usage?.memoryMb || 0}
              subtitle={t('mb')}
              bottomLabel={t('limit')}
              bottomValue={`${format.number(resources?.memoryMb || 0)} ${t('mb')}`}
              icon={<Database size={14} />}
            />
            <MetricCard
              title={t('disk')}
              value={usage?.diskMb || 0}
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
          void fetchCurrentUser({ force: true }).catch((err) => {
            console.warn('User refresh after renewal failed:', err);
          });
          void loadDashboardData();
        }}
        userCoins={getCachedUserSync()?.coins}
        isHourly={isHourly}
        deleting={deletingId}
      />

      {showCreateDrawer && (
        <CreateServerDrawer
          onClose={() => setShowCreateDrawer(false)}
          onUpdate={() => {
            setShowCreateDrawer(false);
            loadDashboardData();
          }}
        />
      )}

      {editingServerId && (
        <EditServerDrawer
          serverId={editingServerId}
          onClose={() => setEditingServerId(null)}
          onUpdate={() => {
            setEditingServerId(null);
            loadDashboardData();
          }}
        />
      )}
    </div>
  );
}
