'use client';

import React, { useState } from 'react';
import { ExternalLink, FileText, Pencil, Shield } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import { useAdminTabSettings } from '@/hooks/admin/settings';
import { AdminLegalTabSkeleton } from '@/components/skeletons/legal';
import { LegalEditorDrawer } from './LegalEditorDrawer';

interface LegalSettingsPayload {
  legal: {
    siteName: string;
    locales: string[];
    termsContent: string;
    termsTranslations: Record<string, string>;
    termsUpdatedAt: string | null;
    privacyContent: string;
    privacyTranslations: Record<string, string>;
    privacyUpdatedAt: string | null;
    defaults: {
      terms: Record<string, string>;
      privacy: Record<string, string>;
    };
  };
}

const DEFAULT_LEGAL_SETTINGS: LegalSettingsPayload = {
  legal: {
    siteName: 'PteroDash',
    locales: [],
    termsContent: '',
    termsTranslations: {},
    termsUpdatedAt: null,
    privacyContent: '',
    privacyTranslations: {},
    privacyUpdatedAt: null,
    defaults: { terms: {}, privacy: {} },
  },
};

export function LegalTab() {
  const t = useTranslations('AdminSettings');
  const tCommon = useTranslations('Common');
  const format = useFormatter();
  const [editingDoc, setEditingDoc] = useState<'terms' | 'privacy' | null>(null);

  const { formData, loading, saving, saveSection } = useAdminTabSettings<LegalSettingsPayload>(
    'legal',
    DEFAULT_LEGAL_SETTINGS
  );

  if (loading) {
    return <AdminLegalTabSkeleton />;
  }

  const legal = formData.legal || DEFAULT_LEGAL_SETTINGS.legal;
  const rows: Array<{
    type: 'terms' | 'privacy';
    icon: React.ReactNode;
    title: string;
    description: string;
    translations: Record<string, string>;
    updatedAt: string | null;
  }> = [
    {
      type: 'terms',
      icon: <FileText size={16} />,
      title: t('legalTermsTitle'),
      description: t('legalTermsDesc'),
      translations: legal.termsTranslations || {},
      updatedAt: legal.termsUpdatedAt || null,
    },
    {
      type: 'privacy',
      icon: <Shield size={16} />,
      title: t('legalPrivacyTitle'),
      description: t('legalPrivacyDesc'),
      translations: legal.privacyTranslations || {},
      updatedAt: legal.privacyUpdatedAt || null,
    },
  ];

  const activeRow = rows.find((r) => r.type === editingDoc) || null;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <section>
        <div className="mb-5">
          <h3 className="text-lg font-semibold text-foreground">{t('legalSettingsTitle')}</h3>
          <p className="mt-1.5 text-sm text-fg-dim">{t('legalSettingsDesc')}</p>
        </div>

        <div className="divide-y divide-foreground/[0.06]">
          {rows.map((row) => {
            const customCount = Object.values(row.translations).filter((v) => String(v || '').trim()).length;
            return (
              <div
                key={row.type}
                className="px-4 sm:px-5 py-4 transition hover:bg-foreground/[0.02]"
              >
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-4">
                  <div className="flex min-w-0 items-start justify-between gap-3 md:flex-1">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-8 w-8 md:h-9 md:w-9 shrink-0 items-center justify-center text-fg-secondary">
                        {row.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-fg-secondary">{row.title}</p>
                          <Link
                            href={`/${row.type}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-fg-dim transition-colors hover:text-[#FF5722]"
                          >
                            <span>/{row.type}</span>
                            <ExternalLink size={11} />
                          </Link>
                        </div>
                        <p className="mt-0.5 text-xs sm:text-[13px] text-fg-dim">{row.description}</p>
                        <p className="mt-1 text-[11px] text-fg-faint tabular-nums">
                          {customCount > 0
                            ? t('legalCustomLanguagesSummary', {
                                count: customCount,
                                date: row.updatedAt
                                  ? format.dateTime(new Date(row.updatedAt), { dateStyle: 'medium' })
                                  : '—',
                              })
                            : t('legalDefaultTemplatesActive')}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setEditingDoc(row.type)}
                      className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface-5 px-2.5 text-xs font-medium text-fg-secondary transition hover:bg-surface-card disabled:cursor-not-allowed disabled:opacity-50 md:hidden"
                    >
                      <Pencil size={11} />
                      {tCommon('edit')}
                    </button>
                  </div>

                  <div className="hidden md:flex shrink-0 items-center justify-end">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setEditingDoc(row.type)}
                      className="flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface-5 px-3 text-xs font-medium text-fg-secondary transition hover:bg-surface-card disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Pencil size={11} />
                      {tCommon('edit')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-5 px-4 sm:px-5 text-xs leading-relaxed text-fg-faint">
          {t('legalFallbackNote')}
        </p>
      </section>

      <LegalEditorDrawer
        isOpen={Boolean(activeRow)}
        docType={activeRow?.type || 'terms'}
        title={activeRow?.title || t('legalTermsTitle')}
        translations={activeRow?.translations || {}}
        defaults={activeRow ? (legal.defaults?.[activeRow.type] || {}) : {}}
        saving={saving}
        onClose={() => setEditingDoc(null)}
        onSavePatch={async (patch, savedLabel) => {
          const payloadKey = activeRow?.type === 'privacy' ? 'privacyTranslations' : 'termsTranslations';
          await saveSection({ legal: { [payloadKey]: patch } }, savedLabel);
        }}
      />
    </div>
  );
}
