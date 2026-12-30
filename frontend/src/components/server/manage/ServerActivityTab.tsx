'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { RefreshCw } from 'lucide-react';
import { SharedLogsTable, type LogEntry } from '@/components/ui/SharedLogsTable';
import { Pagination } from '@/components/Pagination';
import { useToast } from '@/components/ui/ToastProvider';
import { serverManageRequest } from '@/hooks/server/manage';
import type { ActivityPage, ServerManageMode } from '@/hooks/server/manage';

interface ServerActivityTabProps {
  mode: ServerManageMode;
  serverId: string;
}

const PAGE_SIZE = 25;

export function ServerActivityTab({ mode, serverId }: ServerActivityTabProps) {
  const t = useTranslations('ServerManage');
  const tCommon = useTranslations('Common');
  const { showError } = useToast();
  const [activity, setActivity] = useState<ActivityPage | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const targetKey = `${mode}:${serverId}`;
  const [prevKey, setPrevKey] = useState(targetKey);
  if (prevKey !== targetKey) { setPrevKey(targetKey); setLoading(true); }

  const loadActivity = useCallback(async (targetPage: number) => {
    setLoading(true);
    try {
      const data = await serverManageRequest<ActivityPage>(
        mode,
        serverId,
        `/activity?page=${targetPage}&perPage=${PAGE_SIZE}`
      );
      setActivity(data);
      setPage(targetPage);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setLoading(false);
    }
  }, [mode, serverId, showError]);

  useEffect(() => {
    let active = true;
    serverManageRequest<ActivityPage>(mode, serverId, `/activity?page=1&perPage=${PAGE_SIZE}`)
      .then((data) => { if (active) { setActivity(data); setPage(1); } })
      .catch((err) => { if (active) showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mode, serverId, showError]);

  const mappedLogs = useMemo<LogEntry[]>(() => {
    return (activity?.data || []).map((item) => {
      const meta = item.meta || item.properties || {};
      return {
        id: item.id || item.requestId || `${item.event}-${item.timestamp}`,
        action: item.action || item.event,
        category: item.category || (item.source === 'panel' ? 'system_event' : 'user_activity'),
        createdAt: item.createdAt || item.timestamp || '',
        actorType: item.actorType || (item.source === 'panel' ? (item.actor ? 'user' : 'system') : 'self'),
        ip: item.ip || null,
        userAgent: item.userAgent || null,
        location: item.location || null,
        success: item.success,
        severity: item.severity || 'INFO',
        meta,
        actorId: item.actorId || null,
        actorRole: item.actorRole || item.actor?.role || null,
        actorUsername: item.actorUsername || item.actor?.username || null,
        resourceId: item.resourceId || serverId,
        resourceType: item.resourceType || 'server',
        method: item.method || null,
        path: item.path || null,
        statusCode: item.statusCode ?? null,
        durationMs: item.durationMs ?? null,
        sessionId: item.sessionId || null,
        targetUserId: item.targetUserId || null,
      };
    });
  }, [activity, serverId]);

  const meta = activity?.meta;

  return (
    <div className="w-full space-y-4 font-sans">
      <div className="flex items-center justify-between gap-2 px-4 sm:px-5">
        <h2 className="text-sm font-semibold text-foreground">{t('tabs.logs')}</h2>
        <button
          type="button"
          onClick={() => void loadActivity(page)}
          aria-label={tCommon('refresh')}
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-foreground/[0.08] bg-foreground/[0.03] text-fg-dim transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      <SharedLogsTable
        logs={mappedLogs}
        loading={loading}
        variant={mode === 'admin' ? 'admin' : 'user'}
      />

      {meta && meta.totalPages > 1 && (
        <Pagination
          currentPage={meta.page}
          totalPages={meta.totalPages}
          totalItems={meta.total}
          pageSize={meta.perPage}
          onPageChange={(next) => void loadActivity(next)}
          loading={loading}
          itemName={tCommon('logs').toLowerCase()}
        />
      )}
    </div>
  );
}
