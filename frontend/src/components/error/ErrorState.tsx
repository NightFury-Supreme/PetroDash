'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import Footer from '@/components/Footer';
import { ErrorHeader } from './ErrorHeader';
import type { ErrorStateProps } from './Error.types';

export function ErrorState({
  icon,
  kicker: _kicker,
  title,
  description,
  buttons,
  fullScreen = false,
  errorString,
  header,
  footer,
  showFooter,
}: ErrorStateProps) {
  const minHeightClass = fullScreen ? 'min-h-[100dvh] bg-background justify-between' : 'flex-1 min-h-[calc(100dvh-60px)]';
  const shouldRenderFooter = showFooter !== undefined ? showFooter : fullScreen;
  const renderedHeader = header !== undefined ? header : (fullScreen ? <ErrorHeader /> : null);
  const t = useTranslations('ErrorState');

  let displayTitle = title;

  if (errorString) {
    const e = errorString.toLowerCase();
    if (e.includes('rate limit') || e.includes('rate_limit') || e.includes('too many requests')) {
      displayTitle = t('titleTooManyRequests');
    } else if (e.includes('forbidden') || e.includes('unauthorized') || e.includes('access denied')) {
      displayTitle = t('titleForbidden');
    } else if (e.includes('not found')) {
      displayTitle = t('titleNotFound');
    }
  }

  const content = (
    <section className="text-center w-full max-w-[620px]">
      <div className="mx-auto mb-[24px] flex items-center justify-center text-[#FF5722]" aria-hidden="true">
        {icon}
      </div>
      <h1
        id="error-title"
        className="m-0 text-foreground text-[clamp(28px,4vw,38px)] leading-[1.15] font-semibold tracking-[-0.04em] break-words"
      >
        {displayTitle}
      </h1>
      <div className="max-w-[500px] mx-auto mt-3.5 text-fg-dim text-[12px] sm:text-[13px] leading-[1.7]">
        {description}
      </div>
      {buttons && (
        <div className="mt-[29px] flex flex-wrap items-center justify-center gap-3">
          {buttons}
        </div>
      )}
    </section>
  );

  return (
    <div
      role="region"
      aria-labelledby="error-title"
      className={`flex flex-col w-full font-sans ${minHeightClass}`}
    >
      {renderedHeader}
      {fullScreen ? (
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 flex flex-col items-center justify-center py-8 sm:py-12 px-4 outline-none"
        >
          {content}
        </main>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center py-8 sm:py-12 px-4">
          {content}
        </div>
      )}
      {shouldRenderFooter && (footer ?? <Footer className="mt-auto" />)}
    </div>
  );
}
