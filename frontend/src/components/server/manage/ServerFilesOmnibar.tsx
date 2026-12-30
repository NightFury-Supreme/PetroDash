'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronRight, CornerDownLeft, Home, Search, X } from 'lucide-react';
import { normalizeDirectoryPath } from './fileManagerUtils';

type OmnibarMode = 'breadcrumbs' | 'address' | 'search';

interface ServerFilesOmnibarProps {
  directory: string;
  searchQuery: string;
  shortcutsDisabled: boolean;
  onSearchChange: (value: string) => void;
  onNavigate: (dir: string) => void;
}

export function ServerFilesOmnibar({
  directory,
  searchQuery,
  shortcutsDisabled,
  onSearchChange,
  onNavigate,
}: ServerFilesOmnibarProps) {
  const t = useTranslations('ServerManage');
  const [mode, setMode] = useState<OmnibarMode>('breadcrumbs');
  const [draftPath, setDraftPath] = useState(directory);
  const [prevDirectory, setPrevDirectory] = useState(directory);
  const addressRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const breadcrumbs = directory === '/' ? [] : directory.split('/').filter(Boolean);

  if (prevDirectory !== directory) {
    setPrevDirectory(directory);
    setDraftPath(directory);
  }

  useEffect(() => {
    if (mode === 'address') {
      requestAnimationFrame(() => {
        addressRef.current?.focus();
        addressRef.current?.select();
      });
    } else if (mode === 'search') {
      requestAnimationFrame(() => {
        searchRef.current?.focus();
      });
    }
  }, [mode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shortcutsDisabled) return;
      const target = e.target as HTMLElement | null;
      const typing = Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable));
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') || (e.altKey && e.key.toLowerCase() === 'd')) {
        e.preventDefault();
        setDraftPath(directory);
        setMode('address');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && !typing) {
        e.preventDefault();
        setMode('search');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [directory, shortcutsDisabled]);

  const submitAddress = (e?: React.FormEvent) => {
    e?.preventDefault();
    const target = normalizeDirectoryPath(draftPath);
    setDraftPath(target);
    setMode('breadcrumbs');
    onNavigate(target);
  };

  const exitSearch = () => {
    onSearchChange('');
    setMode('breadcrumbs');
  };

  if (mode === 'address') {
    return (
      <form
        onSubmit={submitAddress}
        className="flex h-9 min-w-0 flex-1 items-center gap-1 rounded-lg border border-[#FF5722]/60 bg-foreground/[0.02] px-2.5 font-mono text-xs text-foreground transition-colors"
      >
        <input
          ref={addressRef}
          type="text"
          dir="ltr"
          value={draftPath}
          onChange={(e) => setDraftPath(e.target.value)}
          onBlur={() => {
            setDraftPath(directory);
            setMode('breadcrumbs');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setDraftPath(directory);
              setMode('breadcrumbs');
            }
          }}
          placeholder={t('files.addressPlaceholder')}
          aria-label={t('files.addressPlaceholder')}
          className="min-w-0 flex-1 bg-transparent px-1 outline-none placeholder-fg-dim"
        />
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            submitAddress();
          }}
          title={t('files.goToPath')}
          aria-label={t('files.goToPath')}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-fg-secondary transition-colors hover:bg-foreground/[0.08] hover:text-[#FF5722]"
        >
          <CornerDownLeft size={13} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            setDraftPath(directory);
            setMode('breadcrumbs');
          }}
          aria-label={t('common.cancel')}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-fg-dim transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
        >
          <X size={13} />
        </button>
      </form>
    );
  }

  if (mode === 'search') {
    return (
      <div className="flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-[#FF5722]/60 bg-foreground/[0.02] px-2.5 text-xs text-foreground transition-colors">
        <Search size={13} className="shrink-0 text-fg-dim" />
        <input
          ref={searchRef}
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              exitSearch();
            }
          }}
          placeholder={t('files.searchPatternPlaceholder')}
          aria-label={t('files.searchPatternPlaceholder')}
          className="min-w-0 flex-1 bg-transparent outline-none placeholder-fg-dim"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label={t('files.uploadClear')}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-fg-dim transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
          >
            <X size={12} />
          </button>
        )}
        <span className="h-4 w-px shrink-0 bg-foreground/[0.08]" />
        <button
          type="button"
          onClick={exitSearch}
          title={t('files.closeSearch')}
          aria-label={t('files.closeSearch')}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#FF5722]/15 text-[#FF5722] transition-colors hover:bg-[#FF5722]/25"
        >
          <Search size={13} />
        </button>
      </div>
    );
  }

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setDraftPath(directory);
          setMode('address');
        }
      }}
      title={t('files.editAddress')}
      className="flex h-9 min-w-0 flex-1 cursor-text items-center gap-1 rounded-lg border border-foreground/[0.08] bg-foreground/[0.02] px-2 font-mono text-xs text-fg-secondary transition-colors hover:border-foreground/[0.14]"
    >
      <nav
        dir="ltr"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setDraftPath(directory);
            setMode('address');
          }
        }}
        className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto px-1"
      >
        <button
          type="button"
          aria-label={t('files.rootDirectory')}
          onClick={(e) => {
            e.stopPropagation();
            onNavigate('/');
          }}
          className="flex shrink-0 items-center rounded px-1 py-1 transition-colors hover:bg-foreground/[0.06] hover:text-[#FF5722]"
        >
          <Home size={13} />
        </button>
        {breadcrumbs.map((part, idx) => {
          const target = `/${breadcrumbs.slice(0, idx + 1).join('/')}`;
          return (
            <span key={target} className="flex shrink-0 items-center gap-0.5">
              <ChevronRight size={12} aria-hidden="true" className="text-foreground/30" />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigate(target);
                }}
                className={`rounded px-1.5 py-0.5 transition-colors hover:bg-foreground/[0.06] hover:text-[#FF5722] ${idx === breadcrumbs.length - 1 ? 'font-medium text-foreground' : ''}`}
              >
                {part}
              </button>
            </span>
          );
        })}
      </nav>

      <span className="h-4 w-px shrink-0 bg-foreground/[0.08]" />

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setMode('search');
        }}
        title={t('files.searchPlaceholder')}
        aria-label={t('files.searchPlaceholder')}
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded transition-colors hover:bg-foreground/[0.08] ${
          searchQuery ? 'bg-[#FF5722]/15 text-[#FF5722]' : 'text-fg-dim hover:text-foreground'
        }`}
      >
        <Search size={13} />
      </button>
    </div>
  );
}
