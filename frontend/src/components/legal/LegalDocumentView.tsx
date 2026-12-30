'use client';

import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslations, useFormatter, useLocale } from 'next-intl';
import { FileText, Globe, Printer, Shield } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { resolveCdnUrl } from '@/utils/cdn';
import { fetchWithRetry } from '@/utils/fetchWithRetry';
import { getCachedUserSync } from '@/utils/userCache';
import { useCurrentYear } from '@/hooks/useCurrentYear';
import { ThemeToggle } from '@/components/theme';
import LanguageSwitcher from '@/components/auth/layout/LanguageSwitcher';
import { EmptyState } from '@/components/ui/EmptyState';
import { LegalMarkdown } from './LegalMarkdown';
import { LegalTableOfContents } from './LegalTableOfContents';
import { extractLegalHeadings } from './legalMarkdownUtils';
import { useLegalScrollSpy } from './useLegalScrollSpy';
import { LegalDocumentSkeleton } from '@/components/skeletons/legal';
import type { LegalResponse } from './types';

export type { LegalResponse };

const legalInFlight = new Map<string, Promise<LegalResponse>>();

function fetchLegalSingleFlight(type: 'terms' | 'privacy', locale: string): Promise<LegalResponse> {
  const key = `${type}:${locale}`;
  const existing = legalInFlight.get(key);
  if (existing) return existing;

  const base = process.env.NEXT_PUBLIC_API_BASE || '';
  const promise = fetchWithRetry(
    `${base}/api/legal/${type}?locale=${encodeURIComponent(locale)}`,
    undefined,
    2,
    400
  )
    .then(async (res) => {
      if (!res.ok) throw new Error('ERR_LEGAL_LOAD');
      return (await res.json()) as LegalResponse;
    })
    .finally(() => {
      legalInFlight.delete(key);
    });

  legalInFlight.set(key, promise);
  return promise;
}

export function LegalDocumentView({
  type,
  initialData = null,
  initialLocale,
}: {
  type: 'terms' | 'privacy';
  initialData?: LegalResponse | null;
  initialLocale?: string;
}) {
  const t = useTranslations('Legal');
  const format = useFormatter();
  const locale = useLocale();
  const year = useCurrentYear();

  const hasMatchingInitial = Boolean(
    initialData && initialData.type === type && (!initialLocale || initialData.requestedLocale === locale || initialLocale === locale)
  );
  const fetchKey = `${type}:${locale}`;
  const [data, setData] = useState<LegalResponse | null>(hasMatchingInitial ? initialData : null);
  const [loading, setLoading] = useState(!hasMatchingInitial);
  const [error, setError] = useState(false);
  const [prevFetchKey, setPrevFetchKey] = useState(fetchKey);

  if (prevFetchKey !== fetchKey) {
    setPrevFetchKey(fetchKey);
    if (hasMatchingInitial && initialData) {
      setData(initialData);
      setLoading(false);
      setError(false);
    } else {
      setLoading(true);
      setError(false);
    }
  }

  const headings = useMemo(
    () => (data?.content ? extractLegalHeadings(data.content) : []),
    [data]
  );
  const { activeHeading, selectHeading } = useLegalScrollSpy(headings, fetchKey);

  const hasSession = useSyncExternalStore(
    () => () => {},
    () => Boolean(getCachedUserSync()?.id),
    () => false
  );

  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.host,
    () => ''
  );

  useEffect(() => {
    if (hasMatchingInitial) return;
    let active = true;
    fetchLegalSingleFlight(type, locale)
      .then((payload) => {
        if (!active) return;
        setData(payload);
        setError(false);
      })
      .catch((err) => {
        console.warn('Failed to load legal document:', err);
        if (!active) return;
        setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [type, locale, hasMatchingInitial]);

  const siteName = data?.siteName || 'PteroDash';
  const iconSrc = resolveCdnUrl(data?.siteIcon || '') || '/logo.svg';
  const brandHref = hasSession ? '/dashboard' : '/login';
  const TitleIcon = type === 'terms' ? FileText : Shield;
  const title = type === 'terms' ? t('termsTitle') : t('privacyTitle');
  const formattedUpdated = data?.updatedAt
    ? t('lastUpdated', { date: format.dateTime(new Date(data.updatedAt), { dateStyle: 'long' }) })
    : null;

  return (
    <div className="legal-print-shell flex min-h-[100dvh] flex-col bg-background font-sans text-foreground">
      <header className="sticky top-0 z-30 border-b border-foreground/[0.06] bg-background/85 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-14 sm:h-16 max-w-5xl items-center justify-between gap-3 sm:gap-4 px-4 sm:px-6">
          <Link href={brandHref} className="flex min-w-0 items-center gap-2.5">
            <img src={iconSrc} alt={siteName} className="h-7 w-auto shrink-0 object-contain" />
            <span className="truncate text-sm font-semibold tracking-tight text-foreground">
              {siteName}
            </span>
          </Link>

          <div className="flex items-center gap-1">
            <ThemeToggle align="right" direction="down" variant="ghost" />
            <LanguageSwitcher align="right" direction="down" variant="ghost" />
          </div>
        </div>
      </header>

      <div className="hidden print:block legal-print-banner">
        <div className="flex items-center justify-between gap-6 border-b border-foreground/15 pb-5">
          <div className="flex items-center gap-3">
            <img src={iconSrc} alt={siteName} className="h-8 w-auto shrink-0 object-contain" />
            <div>
              <p className="text-base font-semibold tracking-tight text-foreground">{siteName}</p>
              {origin && <p className="text-[11px] text-fg-dim">{origin}</p>}
            </div>
          </div>
          <div className="text-end">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#FF5722]">
              {title}
            </p>
            {formattedUpdated && (
              <p className="mt-0.5 text-[11px] text-fg-dim tabular-nums">{formattedUpdated}</p>
            )}
          </div>
        </div>
      </div>

      <main id="main-content" tabIndex={-1} className="legal-print-main mx-auto w-full max-w-5xl flex-1 px-4 py-6 outline-none sm:px-6 sm:py-14">
        <div className="mb-7 sm:mb-10 border-b border-foreground/[0.06] pb-6 sm:pb-8 print:mb-6 print:border-[#FF5722]/60 print:pb-4">
          <div className="mb-5 sm:mb-7 flex overflow-x-auto scrollbar-none items-center gap-5 sm:gap-6 border-b border-foreground/[0.06] print:hidden">
            {(['terms', 'privacy'] as const).map((tab) => {
              const active = type === tab;
              return (
                <Link
                  key={tab}
                  href={`/${tab}`}
                  className={`relative -mb-px whitespace-nowrap py-2.5 text-[13px] font-medium transition-colors ${
                    active ? 'text-foreground' : 'text-fg-dim hover:text-fg-body'
                  }`}
                >
                  {tab === 'terms' ? t('termsTitle') : t('privacyTitle')}
                  {active && (
                    <span className="absolute bottom-0 start-0 end-0 h-[2px] rounded-full bg-[#FF5722]" />
                  )}
                </Link>
              );
            })}
          </div>

          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-foreground print:text-2xl">
                {title}
              </h1>
              {formattedUpdated && (
                <p className="mt-2.5 text-xs text-fg-dim tabular-nums">{formattedUpdated}</p>
              )}
            </div>

            {data?.content && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-9 w-fit items-center gap-1.5 rounded-lg border border-line bg-surface-5 px-3 text-xs font-medium text-fg-secondary transition-colors hover:border-line-card hover:bg-surface-card hover:text-foreground print:hidden"
              >
                <Printer size={13} />
                <span>{t('printDocument')}</span>
              </button>
            )}
          </div>

          {data?.isFallbackLocale && (
            <div className="mt-5 flex items-center gap-2 border-s-2 border-[#FF5722]/70 ps-3 text-xs text-fg-dim print:hidden">
              <Globe size={13} className="shrink-0 text-fg-faint" />
              <span>{t('fallbackLanguageNotice')}</span>
            </div>
          )}
        </div>

        {loading ? (
          <LegalDocumentSkeleton />
        ) : error ? (
          <EmptyState icon={TitleIcon} title={t('loadFailed')} />
        ) : (
          <div className="flex flex-col gap-6 lg:flex-row lg:gap-12 print:block">
            <LegalTableOfContents
              headings={headings}
              activeHeading={activeHeading}
              onSelect={selectHeading}
            />

            <div className="min-w-0 flex-1 max-w-[68ch] print:max-w-none">
              <LegalMarkdown content={data?.content || ''} hideLeadingH1 />

              <section className="legal-software-notice mt-12 border-t border-foreground/[0.08] pt-7">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-fg-faint">
                  {t('softwareNoticeTitle')}
                </p>
                <p className="mt-2.5 text-xs leading-6 text-fg-dim">
                  {['pterodash', 'petrodash'].includes(siteName.trim().toLowerCase())
                    ? t.rich('softwareNoticeBodyDefault', {
                        repo: (chunks) => (
                          <a
                            href="https://github.com/NightFury-Supreme/PetroDash"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-fg-secondary underline decoration-foreground/25 underline-offset-2 transition-colors hover:text-[#FF5722]"
                          >
                            {chunks}
                          </a>
                        ),
                      })
                    : t.rich('softwareNoticeBody', {
                        siteName,
                        repo: (chunks) => (
                          <a
                            href="https://github.com/NightFury-Supreme/PetroDash"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-fg-secondary underline decoration-foreground/25 underline-offset-2 transition-colors hover:text-[#FF5722]"
                          >
                            {chunks}
                          </a>
                        ),
                      })}
                </p>
              </section>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-foreground/[0.06] py-5 sm:py-6 legal-print-footer">
        <div className="mx-auto flex max-w-5xl flex-col items-end sm:items-center justify-between gap-2 px-4 text-xs text-fg-dim text-end sm:text-start sm:flex-row sm:px-6 print:px-0">
          <span className="whitespace-nowrap">© {year} {siteName}</span>
          <div className="flex flex-col items-end sm:items-center gap-1.5 sm:flex-row sm:gap-4">
            <span className="text-fg-dim print:inline">
              {t('softwareFooterLine')}
            </span>
            <nav aria-label={t('legalLinks')} className="flex items-center justify-end gap-4 shrink-0 print:hidden">
              <Link href="/terms" className="inline-flex min-h-[44px] sm:min-h-0 items-center whitespace-nowrap py-2 sm:py-1 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] rounded">
                {t('termsShort')}
              </Link>
              <Link href="/privacy" className="inline-flex min-h-[44px] sm:min-h-0 items-center whitespace-nowrap py-2 sm:py-1 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] rounded">
                {t('privacyShort')}
              </Link>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
