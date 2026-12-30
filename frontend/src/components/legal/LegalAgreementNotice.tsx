'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';

export type LegalAction =
  | 'login'
  | 'register'
  | 'purchase'
  | 'topUp'
  | 'createServer'
  | 'linkAccount'
  | 'redeemGift'
  | 'earn'
  | 'ticket'
  | 'continue';

interface LegalAgreementNoticeProps {
  action: LegalAction;
  className?: string;
}

export function LegalAgreementNotice({ action, className = '' }: LegalAgreementNoticeProps) {
  const t = useTranslations('Legal');

  return (
    <p className={`text-[11px] leading-relaxed text-fg-dim ${className}`}>
      {t.rich(`agreement.${action}Both`, {
        terms: (chunks) => (
          <Link
            href="/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="text-fg-secondary underline underline-offset-2 transition-colors hover:text-[#FF5722]"
          >
            {chunks}
          </Link>
        ),
        privacy: (chunks) => (
          <Link
            href="/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-fg-secondary underline underline-offset-2 transition-colors hover:text-[#FF5722]"
          >
            {chunks}
          </Link>
        ),
      })}
    </p>
  );
}

export function LegalLinksInline({ className = '' }: { className?: string }) {
  const t = useTranslations('Legal');

  return (
    <div className={`inline-flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] text-fg-faint ${className}`}>
      <Link
        href="/terms"
        target="_blank"
        rel="noopener noreferrer"
        className="whitespace-nowrap transition-colors hover:text-fg-secondary"
      >
        {t('termsTitle')}
      </Link>
      <span className="text-fg-ghost" aria-hidden="true">·</span>
      <Link
        href="/privacy"
        target="_blank"
        rel="noopener noreferrer"
        className="whitespace-nowrap transition-colors hover:text-fg-secondary"
      >
        {t('privacyTitle')}
      </Link>
    </div>
  );
}
