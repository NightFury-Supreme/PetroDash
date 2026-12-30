'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Search, X, Loader2 } from 'lucide-react';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { serverManageRequest } from '@/hooks/server/manage';
import type { ServerManageMode, SubuserCandidate } from '@/hooks/server/manage';

import {
  DRAWER_INPUT,
  DRAWER_LABEL,
} from './drawerTableStyles';

const MIN_QUERY_LENGTH = 3;

interface SubuserPickerProps {
  mode: ServerManageMode;
  serverId: string;
  selected: SubuserCandidate[];
  existingEmails: string[];
  existingUsernames: string[];
  onChange: (next: SubuserCandidate[]) => void;
}

export function SubuserPicker({
  mode,
  serverId,
  selected,
  existingEmails,
  existingUsernames,
  onChange,
}: SubuserPickerProps) {
  const t = useTranslations('ServerManage');
  const searchInputId = useId();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SubuserCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const reqIdRef = useRef(0);

  const selectedIds = new Set(selected.map((item) => item.identifier.toLowerCase()));
  const selectedEmails = new Set(selected.map((item) => item.email.toLowerCase()));
  const existingEmailSet = new Set(existingEmails.map((e) => e.toLowerCase()));
  const existingUserSet = new Set(existingUsernames.map((u) => u.toLowerCase()));

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < MIN_QUERY_LENGTH) return;

    const timer = setTimeout(async () => {
      const id = ++reqIdRef.current;
      setLoading(true);
      try {
        const res = await serverManageRequest<{ data: SubuserCandidate[] }>(
          mode,
          serverId,
          `/users/search?q=${encodeURIComponent(trimmed)}`
        );
        if (id === reqIdRef.current) {
          setResults(res.data || []);
          setOpen(true);
        }
      } catch {
        if (id === reqIdRef.current) {
          setResults([]);
        }
      } finally {
        if (id === reqIdRef.current) {
          setLoading(false);
        }
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [query, mode, serverId]);

  const isAlreadyAdded = (cand: SubuserCandidate) =>
    selectedIds.has(cand.identifier.toLowerCase()) ||
    selectedEmails.has(cand.email.toLowerCase());

  const isExistingSubuser = (cand: SubuserCandidate) =>
    existingEmailSet.has(cand.email.toLowerCase()) ||
    existingUserSet.has(cand.username.toLowerCase());

  const addCandidate = (cand: SubuserCandidate) => {
    if (cand.isOwner || isAlreadyAdded(cand) || isExistingSubuser(cand)) return;
    onChange([...selected, cand]);
    setQuery('');
    setResults([]);
    setOpen(false);
  };

  const addExactMatch = (raw: string) => {
    const token = raw.trim().toLowerCase();
    if (!token) return;
    const match = results.find(
      (c) =>
        c.identifier.toLowerCase() === token ||
        c.username.toLowerCase() === token ||
        c.email.toLowerCase() === token
    );
    if (match) {
      addCandidate(match);
    }
  };

  const removeCandidate = (identifier: string) => {
    onChange(selected.filter((item) => item.identifier !== identifier));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      if (query.trim()) {
        e.preventDefault();
        addExactMatch(query);
      }
    } else if (e.key === 'Backspace' && !query && selected.length > 0) {
      removeCandidate(selected[selected.length - 1].identifier);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapRef} className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={searchInputId} className={`${DRAWER_LABEL} mb-0`}>
          {t('users.usersLabel')} <span className="text-[#FF5722]">*</span>
        </label>
        {selected.length > 0 && (
          <span className="font-mono text-[10px] tabular-nums text-fg-dim">
            {t('users.selectedUsersCount', { count: selected.length })}
          </span>
        )}
      </div>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((item) => (
            <span
              key={item.identifier}
              className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-foreground/[0.08] bg-foreground/[0.03] py-1 ps-1.5 pe-1.5 text-[11px] text-fg-secondary"
            >
              <UserAvatar src={item.avatar} username={item.username} size="xs" />
              <span className="truncate font-medium text-foreground">{item.username}</span>
              {item.email && (
                <span className="hidden truncate font-mono text-[10px] text-fg-dim sm:inline">
                  {item.email}
                </span>
              )}
              <button
                type="button"
                onClick={() => removeCandidate(item.identifier)}
                aria-label={t('users.removeUser', { name: item.username })}
                className="ms-0.5 rounded p-0.5 text-fg-dim transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
              >
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative">
        <Search size={14} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-fg-dim" />
        <input
          id={searchInputId}
          type="text"
          dir="ltr"
          value={query}
          onFocus={() => {
            if (results.length > 0 || query.trim().length >= MIN_QUERY_LENGTH) setOpen(true);
          }}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            if (next.trim().length < MIN_QUERY_LENGTH) {
              reqIdRef.current += 1;
              setResults([]);
              setLoading(false);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={t('users.userSearchPlaceholder')}
          className={`${DRAWER_INPUT} ps-9 pe-9`}
        />
        {loading && (
          <Loader2 size={14} className="absolute end-3.5 top-1/2 -translate-y-1/2 animate-spin text-fg-dim" />
        )}

        {open && query.trim().length >= MIN_QUERY_LENGTH && (
          <div className="absolute inset-x-0 top-[calc(100%+4px)] z-50 overflow-hidden rounded-lg border border-line bg-surface-3 p-1 shadow-xl">
            {results.length > 0 ? (
              <div className="max-h-60 space-y-0.5 overflow-y-auto">
                {results.map((cand) => {
                  const disabled = Boolean(cand.isOwner || isAlreadyAdded(cand) || isExistingSubuser(cand));
                  const statusLabel = cand.isOwner
                    ? t('users.badgeOwner')
                    : isExistingSubuser(cand)
                      ? t('users.badgeExisting')
                      : isAlreadyAdded(cand)
                        ? t('users.badgeSelected')
                        : null;
                  return (
                    <button
                      key={`${cand.source}-${cand.identifier}`}
                      type="button"
                      disabled={disabled}
                      onClick={() => addCandidate(cand)}
                      className="flex w-full items-center justify-between gap-3 rounded px-2.5 py-2 text-start transition-colors hover:bg-foreground/10 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <UserAvatar src={cand.avatar} username={cand.username} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-foreground">{cand.username}</div>
                          <div className="truncate font-mono text-[10px] text-fg-dim">{cand.email}</div>
                        </div>
                      </div>
                      {statusLabel && (
                        <span className="shrink-0 rounded bg-foreground/[0.06] px-2 py-0.5 text-[10px] text-fg-dim">
                          {statusLabel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : !loading ? (
              <div className="px-3 py-2.5 text-center text-xs text-fg-dim">
                {t('users.noUserFound')}
              </div>
            ) : null}
          </div>
        )}
      </div>

      <p className="text-[11px] text-fg-dim">{t('users.userSearchHint')}</p>
    </div>
  );
}
