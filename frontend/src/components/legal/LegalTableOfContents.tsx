'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { HeadingItem } from './legalMarkdownUtils';

interface LegalTableOfContentsProps {
  headings: HeadingItem[];
  activeHeading: string;
  onSelect: (id: string) => void;
}

export function LegalTableOfContents({
  headings,
  activeHeading,
  onSelect,
}: LegalTableOfContentsProps) {
  const t = useTranslations('Legal');
  const [mobileOpen, setMobileOpen] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  const itemRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const [indicator, setIndicator] = useState<{ top: number; height: number; ready: boolean }>({
    top: 0,
    height: 24,
    ready: false,
  });

  const resolvedActive = activeHeading || headings[0]?.id || '';

  const updateIndicator = useCallback(() => {
    const el = resolvedActive ? itemRefs.current[resolvedActive] : null;
    if (!el) return;
    setIndicator({
      top: el.offsetTop,
      height: el.offsetHeight,
      ready: true,
    });
  }, [resolvedActive]);

  useLayoutEffect(() => {
    const frame = requestAnimationFrame(updateIndicator);
    return () => cancelAnimationFrame(frame);
  }, [updateIndicator, headings]);

  useEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateIndicator);
    ro.observe(list);
    return () => ro.disconnect();
  }, [updateIndicator]);

  if (headings.length === 0) return null;

  const handleJump = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    const wasMobileOpen = mobileOpen;
    if (wasMobileOpen) setMobileOpen(false);
    onSelect(id);
    const performScroll = () => {
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
    if (wasMobileOpen && typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(() => requestAnimationFrame(performScroll));
    } else {
      performScroll();
    }
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `#${encodeURIComponent(id)}`);
    }
  };

  return (
    <>
      <div className="lg:hidden print:hidden border-b border-foreground/[0.06] pb-4">
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          className="flex min-h-9 w-full items-center justify-between gap-2 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-fg-faint hover:text-fg-secondary transition-colors"
        >
          <span>{t('onThisPage')}</span>
          <ChevronDown
            size={15}
            className={`shrink-0 transition-transform duration-200 ${mobileOpen ? 'rotate-180 text-foreground' : ''}`}
          />
        </button>
        <div
          className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
            mobileOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          }`}
          aria-hidden={!mobileOpen}
        >
          <div className="overflow-hidden">
            <ul className="mt-2 space-y-0.5 border-s border-foreground/[0.06]">
              {headings.map((h) => {
                const isActive = resolvedActive === h.id;
                return (
                  <li key={h.id}>
                    <a
                      href={`#${h.id}`}
                      onClick={(e) => handleJump(e, h.id)}
                      className={`block py-2 text-[13px] leading-snug transition-colors ${
                        h.level === 3 ? 'ps-6' : 'ps-3.5'
                      } ${
                        isActive ? 'text-foreground border-s-2 border-[#FF5722] -ms-px' : 'text-fg-dim hover:text-fg-body'
                      }`}
                    >
                      {h.text}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>

      <aside className="hidden w-56 shrink-0 lg:block print:hidden">
      <nav className="sticky top-24">
        <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-fg-faint">
          {t('onThisPage')}
        </p>
        <ul ref={listRef} className="relative space-y-1 border-s border-foreground/[0.06]">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -start-[1px] top-0 w-[2px] rounded-full bg-[#FF5722] will-change-transform transition-[transform,height,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transform: `translateY(${indicator.top}px)`,
              height: `${indicator.height}px`,
              opacity: indicator.ready ? 1 : 0,
            }}
          />
          {headings.map((h) => {
            const isActive = resolvedActive === h.id;
            return (
              <li
                key={h.id}
                ref={(node) => {
                  itemRefs.current[h.id] = node;
                }}
              >
                <a
                  href={`#${h.id}`}
                  onClick={(e) => handleJump(e, h.id)}
                  className={`block py-1.5 text-[12.5px] leading-snug transition-colors duration-200 ${
                    h.level === 3 ? 'ps-6' : 'ps-3.5'
                  } ${
                    isActive ? 'text-foreground' : 'text-fg-dim hover:text-fg-body'
                  }`}
                >
                  {h.text}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
      </aside>
    </>
  );
}
