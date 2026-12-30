'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useTranslations, useFormatter } from 'next-intl';
import { ExternalLink, Loader2, RotateCcw, Save } from 'lucide-react';
import { locales, localeLabels, type Locale } from '@/i18n/routing';
import { Drawer } from '@/components/ui/Drawer';
import { SelectDropdown, type SelectDropdownOption } from '@/components/ui/SelectDropdown';
import { LegalMarkdown, applyMarkdownTool, type MarkdownToolId } from '@/components/legal';
import { LegalMarkdownToolbar } from './LegalMarkdownToolbar';

interface LegalEditorDrawerProps {
  isOpen: boolean;
  docType: 'terms' | 'privacy';
  title: string;
  translations: Record<string, string>;
  defaults: Record<string, string>;
  saving: boolean;
  onClose: () => void;
  onSavePatch: (patch: Record<string, string>, savedLabel: string) => Promise<void>;
}

export function LegalEditorDrawer({
  isOpen,
  docType,
  title,
  translations,
  defaults,
  saving,
  onClose,
  onSavePatch,
}: LegalEditorDrawerProps) {
  const t = useTranslations('AdminSettings');
  const tCommon = useTranslations('Common');
  const format = useFormatter();

  const [selectedLocale, setSelectedLocale] = useState<Locale>('en');
  const [mode, setMode] = useState<'write' | 'split' | 'preview'>('split');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [prevOpen, setPrevOpen] = useState(false);
  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen);
    if (isOpen) {
      setDrafts({});
      setMode('split');
    }
  }

  const savedValue = translations[selectedLocale] ?? '';
  const defaultValue = defaults[selectedLocale] ?? defaults.en ?? '';
  const hasDraft = Object.prototype.hasOwnProperty.call(drafts, selectedLocale);
  const currentValue = hasDraft ? drafts[selectedLocale] : (savedValue.trim() ? savedValue : defaultValue);
  const isSavedCustom = Boolean(savedValue.trim());
  const isResetPending = hasDraft && drafts[selectedLocale] === '';
  const isCustomActive = isResetPending ? false : (isSavedCustom || hasDraft);

  const dirtyEntries = useMemo(() => {
    const out: Record<string, string> = {};
    for (const [code, val] of Object.entries(drafts)) {
      const orig = translations[code] ?? '';
      if (val !== orig) {
        if (!val.trim() && !orig.trim()) continue;
        out[code] = val;
      }
    }
    return out;
  }, [drafts, translations]);

  const dirtyCount = Object.keys(dirtyEntries).length;
  const activeMeta = localeLabels[selectedLocale] || localeLabels.en;
  const publicHref = selectedLocale === 'en' ? `/${docType}` : `/${selectedLocale}/${docType}`;

  const localeOptions: SelectDropdownOption<Locale>[] = useMemo(
    () =>
      locales.map((code) => {
        const meta = localeLabels[code];
        const hasOverride = Object.prototype.hasOwnProperty.call(dirtyEntries, code)
          ? Boolean(dirtyEntries[code].trim())
          : Boolean(translations[code]?.trim());
        return {
          value: code,
          label: (
            <span className="flex w-full items-center justify-between gap-2">
              <span className="flex items-center gap-2 truncate">
                <span>{meta.flag}</span>
                <span className="truncate">{meta.label}</span>
              </span>
              {hasOverride && (
                <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-[#FF5722]">
                  {t('legalCustomBadge')}
                </span>
              )}
            </span>
          ),
        };
      }),
    [dirtyEntries, translations, t]
  );

  const handleToolbar = (toolId: MarkdownToolId) => {
    const el = textareaRef.current;
    const base = isResetPending ? defaultValue : currentValue;
    const next = applyMarkdownTool(el, base, toolId);
    setDrafts((prev) => ({ ...prev, [selectedLocale]: next.value }));
    requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(next.selectionStart, next.selectionEnd);
    });
  };

  const handleResetLocale = () => {
    if (isSavedCustom) {
      setDrafts((prev) => ({ ...prev, [selectedLocale]: '' }));
    } else {
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[selectedLocale];
        return next;
      });
    }
  };

  const handleSave = async () => {
    if (dirtyCount === 0 || saving) return;
    await onSavePatch(dirtyEntries, t('legalSavedSuccess', { doc: title }));
    setDrafts({});
    onClose();
  };

  const editorText = isResetPending ? defaultValue : currentValue;

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={t(docType === 'terms' ? 'legalTermsDesc' : 'legalPrivacyDesc')}
      panelClassName="max-w-[min(68rem,100%)]"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
      headerExtra={
        <a
          href={publicHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-fg-dim transition-colors hover:text-[#FF5722]"
        >
          <span>{publicHref}</span>
          <ExternalLink size={11} />
        </a>
      }
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 text-xs text-fg-dim">
            {dirtyCount > 0
              ? t('legalUnsavedChanges', { count: dirtyCount })
              : isCustomActive
              ? t('legalUsingCustom', { lang: activeMeta.label })
              : t('legalUsingDefault', { lang: activeMeta.label })}
          </p>
          <div className="ms-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-line px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-fg-dim transition-colors hover:bg-surface-4 hover:text-foreground disabled:opacity-50"
            >
              {tCommon('cancel')}
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || dirtyCount === 0}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors hover:bg-[#E64D1F] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving ? <Loader2 size={14} className="animate-spin shrink-0" /> : <Save size={14} className="shrink-0" />}
              {tCommon('saveChanges')}
            </button>
          </div>
        </div>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 border-b border-foreground/[0.06] px-4 py-3 sm:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <SelectDropdown
            value={selectedLocale}
            options={localeOptions}
            onChange={(next) => setSelectedLocale(next)}
            disabled={saving}
            className="w-auto min-w-[130px]"
            buttonClassName="h-9 px-2 text-xs bg-transparent border-0 text-fg-secondary hover:bg-foreground/[0.05] hover:text-foreground focus:outline-none"
            menuClassName="bg-surface-1 border border-line-subtle max-h-[280px] min-w-[240px] max-w-[calc(100vw-3rem)]"
            renderSelected={() => (
              <span className="flex items-center gap-2 truncate">
                <span>{activeMeta.flag}</span>
                <span className="truncate">{activeMeta.label}</span>
              </span>
            )}
          />
          {isCustomActive && (
            <button
              type="button"
              onClick={handleResetLocale}
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-transparent px-2.5 text-xs font-medium text-fg-dim transition-colors hover:bg-foreground/[0.05] hover:text-foreground disabled:opacity-50"
            >
              <RotateCcw size={12} />
              {t('legalResetDefault')}
            </button>
          )}
        </div>

        <div className="flex items-center gap-5">
          <div className="flex items-center gap-4">
            {(['write', 'split', 'preview'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setMode(tab)}
                className={`relative py-1.5 text-xs font-medium transition-colors ${
                  mode === tab ? 'text-foreground' : 'text-fg-dim hover:text-fg-body'
                }`}
              >
                {t(tab === 'write' ? 'legalWriteTab' : tab === 'split' ? 'legalSplitTab' : 'legalPreviewTab')}
                {mode === tab && <span className="absolute bottom-0 start-0 end-0 h-[2px] rounded-full bg-[#FF5722]" />}
              </button>
            ))}
          </div>
          <span className="hidden text-[11px] text-fg-faint tabular-nums sm:inline">
            {format.number(editorText.length)} / {format.number(100000)}
          </span>
        </div>
      </div>

      {mode !== 'preview' && (
        <LegalMarkdownToolbar disabled={saving} onAction={handleToolbar} />
      )}

      <div
        className={`min-h-0 flex-1 ${
          mode === 'split'
            ? 'grid grid-cols-1 overflow-y-auto divide-y divide-foreground/[0.06] lg:grid-cols-2 lg:overflow-hidden lg:divide-y-0 lg:divide-x'
            : 'flex flex-col overflow-hidden'
        }`}
      >
        {mode !== 'preview' && (
          <textarea
            ref={textareaRef}
            dir={activeMeta.dir}
            value={editorText}
            onChange={(e) => setDrafts((prev) => ({ ...prev, [selectedLocale]: e.target.value }))}
            maxLength={100000}
            disabled={saving}
            spellCheck={false}
            placeholder={t(docType === 'terms' ? 'legalTermsPlaceholder' : 'legalPrivacyPlaceholder')}
            className="min-h-[240px] w-full flex-1 resize-none bg-transparent px-4 py-4 font-mono text-[12.5px] leading-6 text-fg-secondary placeholder-fg-dim outline-none sm:px-8 sm:py-5 lg:min-h-0"
          />
        )}

        {mode !== 'write' && (
          <div
            dir={activeMeta.dir}
            className="min-h-[220px] flex-1 overflow-y-auto px-4 py-4 sm:px-8 sm:py-6 lg:min-h-0"
          >
            <div className="mx-auto max-w-[68ch]">
              {editorText.trim() ? (
                <LegalMarkdown content={editorText} />
              ) : (
                <p className="text-sm text-fg-dim">{t('legalPreviewEmpty')}</p>
              )}
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}
