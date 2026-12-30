'use client';

import React, { useState, useEffect, useRef } from 'react';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { Search, X, SlidersHorizontal, ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { LogFilters } from '@/hooks/admin/logs';

interface AdminLogsFiltersProps {
  filters: LogFilters;
  onFilterChange: (key: keyof LogFilters, value: string) => void;
  onSearchChange: (value: string) => void;
  onClearFilters: () => void;
  loading: boolean;
  trailing?: React.ReactNode;
}

export function AdminLogsFilters({
  filters,
  onFilterChange,
  onSearchChange,
  onClearFilters,
  loading,
  trailing,
}: AdminLogsFiltersProps) {
  const t = useTranslations('AdminLogs');
  const tActivity = useTranslations('ActivityLog');
  const filterQuery = filters.q || '';
  const [searchTerm, setSearchTerm] = useState(filterQuery);
  const [prevFilterQuery, setPrevFilterQuery] = useState(filterQuery);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  if (prevFilterQuery !== filterQuery) {
    setPrevFilterQuery(filterQuery);
    setSearchTerm(filterQuery);
  }

  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchTerm !== (filters.q || '')) {
        onSearchChange(searchTerm);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [searchTerm, onSearchChange, filters.q]);

  const actionOptions = [
    { value: '', label: t('allActions') },
    { value: 'server.create', label: t('serverCreated') },
    { value: 'server.update', label: t('serverUpdated') },
    { value: 'server.delete', label: t('serverDeleted') },
    { value: 'user.update', label: t('userUpdated') },
    { value: 'payment.purchase.completed', label: t('planPurchased') },
    { value: 'subscription.charged', label: tActivity('subscription.charged') },
    { value: 'subscription.pause', label: tActivity('subscription.pause') },
    { value: 'subscription.resume', label: tActivity('subscription.resume') },
    { value: 'subscription.cancel', label: tActivity('subscription.cancel') },
    { value: 'subscription.status_changed', label: tActivity('subscription.status_changed') },
    { value: 'admin.subscription.create', label: tActivity('admin.subscription.create') },
    { value: 'admin.subscription.charged', label: tActivity('admin.subscription.charged') },
    { value: 'admin.subscription.pause', label: tActivity('admin.subscription.pause') },
    { value: 'admin.subscription.resume', label: tActivity('admin.subscription.resume') },
    { value: 'admin.subscription.cancel', label: tActivity('admin.subscription.cancel') },
    { value: 'admin.subscription.status_changed', label: tActivity('admin.subscription.status_changed') },
    { value: 'shop.purchase', label: t('shopItemPurchased') },
    { value: 'admin.user.update', label: t('adminUserUpdate') },
    { value: 'admin.user.ban', label: tActivity('admin.user.ban') },
    { value: 'admin.user.unban', label: tActivity('admin.user.unban') },
    { value: 'admin.server.update', label: t('adminServerUpdate') },
    { value: 'admin.server.transfer', label: tActivity('admin.server.transfer') },
    { value: 'admin.server.sync_egg', label: tActivity('admin.server.sync_egg') },
    { value: 'admin.server.sync_limits', label: tActivity('admin.server.sync_limits') },
    { value: 'admin.server.sync_location', label: tActivity('admin.server.sync_location') },
    { value: 'admin.server.sync_name', label: tActivity('admin.server.sync_name') },
    { value: 'admin.server.suspend', label: tActivity('admin.server.suspend') },
    { value: 'admin.server.unsuspend', label: tActivity('admin.server.unsuspend') },
    { value: 'auth.login', label: t('userLogin') },
    { value: 'auth.logout', label: t('userLogout') },
    { value: 'auth.register', label: t('userRegistration') },
    { value: 'oauth.discord', label: t('discordLogin') },
    { value: 'oauth.google', label: t('googleLogin') },
  ];

  const resourceTypeOptions = [
    { value: '', label: t('allResources') },
    { value: 'server', label: t('server') },
    { value: 'user', label: t('user') },
    { value: 'plan', label: t('plan') },
    { value: 'payment', label: t('payment') },
    { value: 'subscription', label: tActivity('subscription.resource') },
    { value: 'shop', label: t('shop') },
    { value: 'auth', label: t('authentication') },
    { value: 'admin', label: t('admin') },
  ];

  const severityOptions = [
    { value: '', label: t('allSeverities') },
    { value: 'INFO', label: t('info') },
    { value: 'WARNING', label: t('warning') },
    { value: 'ERROR', label: t('error') },
    { value: 'CRITICAL', label: t('critical') },
  ];

  const activeFilterCount = [
    filters.action !== '',
    filters.resourceType !== '',
    filters.severity !== '',
  ].filter(Boolean).length;

  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-[10px]">
      <div className="relative w-full shrink-0 sm:flex-1 sm:shrink h-[42px] flex items-center gap-2 sm:gap-[10px] px-[11px] sm:px-[13px] border border-line-subtle rounded-[7px] bg-surface-1 text-fg-faint focus-within:border-line-focus focus-within:bg-surface-3 transition-colors">
        <Search size={15} className="shrink-0" />
        <input
          type="text"
          placeholder={t('searchPlaceholder')}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          disabled={loading}
          className="w-full min-w-0 border-0 outline-none bg-transparent text-fg-secondary text-xs sm:text-[11px] placeholder:text-fg-faint"
        />
        {searchTerm && (
          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              onSearchChange('');
            }}
            className="w-[23px] h-[23px] flex-shrink-0 flex items-center justify-center rounded-[5px] text-fg-subtle hover:bg-surface-card hover:text-fg-body transition-colors"
            aria-label={t('clearSearch')}
          >
            <X size={13} />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:gap-[7px] w-full sm:w-auto sm:shrink-0">
        <div className="relative w-full min-w-0 sm:w-[115px]" ref={ref}>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            className={`group flex h-[42px] w-full items-center justify-between gap-1.5 rounded-lg border px-3 text-xs text-fg-dim transition-colors hover:border-line-focus hover:bg-surface-3 hover:text-fg-secondary focus:outline-none ${
              open ? 'border-line-focus bg-surface-3 text-fg-secondary' : 'border-line-subtle bg-surface-1'
            }`}
          >
            <div className="flex items-center gap-[7px] truncate">
              <SlidersHorizontal size={14} className="text-fg-dim shrink-0 group-hover:text-fg-secondary transition-colors" />
              <span className="text-xs text-fg-dim group-hover:text-fg-secondary transition-colors truncate">{t('filters')}</span>
              {activeFilterCount > 0 && (
                <span className="min-w-[17px] h-[17px] inline-flex items-center justify-center px-1 rounded-full bg-foreground/10 text-foreground text-[9px] font-bold shrink-0">
                  {activeFilterCount}
                </span>
              )}
            </div>
            <ChevronDown
              size={14}
              className={`text-fg-dim shrink-0 transition-transform group-hover:text-foreground ${open ? 'rotate-180 text-foreground' : ''}`}
            />
          </button>

          {open && (
            <div className="absolute start-0 sm:start-auto sm:end-0 top-[calc(100%+4px)] z-50 w-[min(420px,calc(100vw-2rem))] rounded-lg border border-line-subtle bg-surface-1 p-1 shadow-xl">
              <div className="min-h-[50px] flex flex-col justify-center px-3 pt-1 border-b border-line pb-3">
                <strong className="text-fg-body text-xs font-semibold mb-[2px]">{t('filters')}</strong>
                <span className="text-fg-subtle text-[10px]">{t('filtersDescription')}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-[12px] p-3">
                <div className="flex flex-col gap-[7px]">
                  <label className="text-fg-subtle text-[9px] font-semibold uppercase tracking-[0.7px]">{t('action')}</label>
                  <SelectDropdown
                    value={filters.action}
                    options={actionOptions}
                    onChange={(val) => onFilterChange('action', val)}
                    className="w-full"
                    buttonClassName="h-8 text-xs bg-surface-4 border border-line-subtle text-fg-secondary hover:bg-surface-5 hover:border-line-strong"
                    menuClassName="bg-surface-4 border border-line-subtle max-h-[180px]"
                  />
                </div>

                <div className="flex flex-col gap-[7px]">
                  <label className="text-fg-subtle text-[9px] font-semibold uppercase tracking-[0.7px]">{t('resource')}</label>
                  <SelectDropdown
                    value={filters.resourceType}
                    options={resourceTypeOptions}
                    onChange={(val) => onFilterChange('resourceType', val)}
                    className="w-full"
                    buttonClassName="h-8 text-xs bg-surface-4 border border-line-subtle text-fg-secondary hover:bg-surface-5 hover:border-line-strong"
                    menuClassName="bg-surface-4 border border-line-subtle"
                  />
                </div>

                <div className="flex flex-col gap-[7px]">
                  <label className="text-fg-subtle text-[9px] font-semibold uppercase tracking-[0.7px]">{t('severity')}</label>
                  <SelectDropdown
                    value={filters.severity}
                    options={severityOptions}
                    onChange={(val) => onFilterChange('severity', val)}
                    className="w-full"
                    buttonClassName="h-8 text-xs bg-surface-4 border border-line-subtle text-fg-secondary hover:bg-surface-5 hover:border-line-strong"
                    menuClassName="bg-surface-4 border border-line-subtle"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 px-3 py-2.5 border-t border-line">
                <button
                  type="button"
                  onClick={onClearFilters}
                  className="text-xs font-medium text-fg-subtle hover:text-fg-body transition-colors"
                >
                  {t('clearFilters')}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="h-8 px-3.5 rounded-md text-xs font-medium bg-foreground/10 text-foreground hover:bg-foreground/15 transition-colors border border-foreground/10"
                >
                  {t('applyFilters')}
                </button>
              </div>
            </div>
          )}
        </div>
        {trailing}
      </div>
    </div>
  );
}

export default AdminLogsFilters;
