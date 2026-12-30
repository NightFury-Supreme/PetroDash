'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { SharedLogsTable } from '@/components/ui/SharedLogsTable';
import { Pagination } from '@/components/Pagination';
import { useActivityLogs } from '@/hooks/profile';

const LOGS_PER_PAGE = 10;

export function ActivityLogSection() {
  const t = useTranslations('Profile');
  const { logs, loading, page, setPage, totalPages, totalLogs } = useActivityLogs(LOGS_PER_PAGE);

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-4 sm:mb-5 flex items-end justify-between">
          <div>
            <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('activityLog')}</h3>
            <p className="mt-1.5 text-sm text-fg-dim">{t('activityLogDesc')}</p>
          </div>
        </div>
        
        <div className="mt-2">
          <SharedLogsTable logs={logs} loading={loading} variant="user" />
        </div>

        <Pagination
          currentPage={page}
          totalPages={totalPages}
          totalItems={totalLogs}
          pageSize={LOGS_PER_PAGE}
          onPageChange={setPage}
          loading={loading}
          itemName={t('events')}
        />
      </section>
    </div>
  );
}
