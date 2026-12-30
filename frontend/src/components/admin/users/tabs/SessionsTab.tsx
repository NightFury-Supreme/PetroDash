'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Laptop } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/ToastProvider';
import { DeleteDrawer } from '@/components/ui/DeleteDrawer';
import { AdminUserSessionsSkeleton } from '@/components/skeletons/admin/user/tabs';
import { useAdminUserSessions } from '@/hooks/admin/users/useAdminUserSessions';
import { AdminSessionRow } from './AdminSessionRow';
import type { AdminUserSession } from '@/hooks/admin/users/types';

interface SessionsTabProps {
  userId: string;
  username?: string;
  canRevoke?: boolean;
}

export function SessionsTab({ userId, canRevoke = true }: SessionsTabProps) {
  const t = useTranslations('admin.users');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const { showSuccess, showError } = useToast();

  const {
    sessions,
    loading,
    revokingId,
    fetchSessions,
    revokeSession,
  } = useAdminUserSessions(userId);

  const [sessionToRevoke, setSessionToRevoke] = useState<AdminUserSession | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const toggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const handleConfirmRevokeSingle = async () => {
    if (!sessionToRevoke) return;
    const res = await revokeSession(sessionToRevoke.id);
    if (res.success) {
      showSuccess(t('sessionRevoked'));
      setSessionToRevoke(null);
    } else {
      const err = res.error || 'ERR_REVOKE_SESSION_FAILED';
      showError(tErrorBackend.has(err) ? tErrorBackend(err) : err);
    }
  };

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-4 sm:mb-5 flex items-end justify-between">
          <div>
            <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('activeSessions')}</h3>
            <p className="mt-1.5 text-sm text-fg-dim">{t('activeSessionsDesc')}</p>
          </div>
        </div>

        {loading ? (
          <AdminUserSessionsSkeleton />
        ) : sessions.length === 0 ? (
          <EmptyState
            icon={Laptop}
            title={t('noActiveSessions')}
            description={t('noActiveSessionsDesc')}
          />
        ) : (
          <>
            <div className="hidden gap-4 grid-cols-[1fr_220px_72px] border-b border-foreground/[0.06] px-4 sm:px-5 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/40 md:grid">
              <span>{tCommon('device')}</span>
              <span className="md:text-end">{tCommon('location')}</span>
              <span className="text-end">{t('actions')}</span>
            </div>
            <div className="divide-y divide-foreground/[0.06] border-y border-foreground/[0.06] md:border-t-0">
              {sessions.map((session, index) => {
                const rowId = session.id || session.ip || String(index);
                return (
                  <AdminSessionRow
                    key={rowId}
                    session={session}
                    onRevoke={() => setSessionToRevoke(session)}
                    isRevoking={revokingId === session.id}
                    disabled={Boolean(revokingId)}
                    canRevoke={canRevoke}
                    isExpanded={expandedId === rowId}
                    onToggle={() => toggleExpand(rowId)}
                  />
                );
              })}
            </div>
          </>
        )}
      </section>

      <DeleteDrawer
        isOpen={Boolean(sessionToRevoke)}
        onClose={() => setSessionToRevoke(null)}
        onConfirm={handleConfirmRevokeSingle}
        entityType={t('revokeSingleTitle')}
        entityName={sessionToRevoke?.device || ''}
        entitySubText={[sessionToRevoke?.browser, sessionToRevoke?.ip].filter(Boolean).join(' • ')}
        warningPoints={[
          t('revokeSingleWarning1'),
        ]}
        requireConfirmText={false}
      />
    </div>
  );
}

export default SessionsTab;
