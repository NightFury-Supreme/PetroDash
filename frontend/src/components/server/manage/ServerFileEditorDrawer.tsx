'use client';

import { useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Save,
  Search,
  WrapText,
} from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { useTheme } from '@/components/theme';
import { formatBytes } from '@/hooks/server/manage';
import { DRAWER_FOOTER_SECONDARY_BTN, DRAWER_PRIMARY_BTN } from './drawerTableStyles';
import { FileTypeIcon } from './ServerFileRow';
import { CodeMirrorEditor, CodeMirrorEditorHandle, CursorPosition } from './CodeMirrorEditor';
import {
  detectLanguageId,
  getEditorLanguageOptions,
  hasBinaryContent,
  PLAIN_LANGUAGE,
} from './editorLanguages';

interface ServerFileEditorDrawerProps {
  isOpen: boolean;
  filePath: string;
  initialContent: string;
  saving: boolean;
  onClose: () => void;
  onSave: (filePath: string, content: string) => Promise<void>;
}

const MIN_FONT_SIZE = 11;
const MAX_FONT_SIZE = 20;

export function ServerFileEditorDrawer({
  isOpen,
  filePath,
  initialContent,
  saving,
  onClose,
  onSave,
}: ServerFileEditorDrawerProps) {
  const t = useTranslations('ServerManage');
  const { resolvedTheme } = useTheme();
  const editorRef = useRef<CodeMirrorEditorHandle>(null);

  const [content, setContent] = useState(initialContent);
  const [languageId, setLanguageId] = useState(() => detectLanguageId(filePath));
  const [wordWrap, setWordWrap] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [fontSize, setFontSize] = useState(13);
  const [cursor, setCursor] = useState<CursorPosition>({ line: 1, col: 1 });
  const [prevSource, setPrevSource] = useState({ initialContent, filePath, isOpen });

  if (
    prevSource.initialContent !== initialContent ||
    prevSource.filePath !== filePath ||
    prevSource.isOpen !== isOpen
  ) {
    setPrevSource({ initialContent, filePath, isOpen });
    setContent(initialContent);
    setLanguageId(detectLanguageId(filePath));
    setCursor({ line: 1, col: 1 });
  }

  const fileName = filePath.split('/').pop() || filePath;
  const isDirty = content !== initialContent;
  const byteSize = useMemo(
    () => (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(content).length : content.length),
    [content]
  );
  const lineCount = useMemo(() => (content.length === 0 ? 1 : content.split('\n').length), [content]);
  const isBinary = useMemo(() => hasBinaryContent(initialContent), [initialContent]);
  const languageOptions = useMemo(() => getEditorLanguageOptions().map((opt) => (
    opt.value === PLAIN_LANGUAGE ? { value: opt.value, label: t('files.editorPlainText') } : opt
  )), [t]);

  const handleSave = () => {
    if (saving || !filePath) return;
    void onSave(filePath, content);
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={fileName}
      subtitle={filePath}
      panelClassName={expanded ? 'max-w-full' : 'max-w-[min(64rem,100vw)] sm:max-w-[min(64rem,96vw)]'}
      bodyClassName="flex flex-col overflow-hidden p-0"
      headerExtra={
        isDirty ? (
          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-amber-600 dark:text-amber-400">
            {t('files.editorUnsaved')}
          </span>
        ) : undefined
      }
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-fg-dim">
            <span>{t('files.editorCursor', { line: cursor.line, col: cursor.col })}</span>
            <span>•</span>
            <span>{t('files.editorLines', { count: lineCount })}</span>
            <span>•</span>
            <span>{formatBytes(byteSize)}</span>
            <span>•</span>
            <span>UTF-8</span>
          </div>
          <div className="ms-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
            <button type="button" onClick={onClose} className={DRAWER_FOOTER_SECONDARY_BTN}>
              {t('common.cancel')}
            </button>
            <button type="button" disabled={saving} onClick={handleSave} className={DRAWER_PRIMARY_BTN}>
              {saving ? <Loader2 size={14} className="animate-spin shrink-0" /> : <Save size={14} className="shrink-0" />}
              {t('files.save')}
            </button>
          </div>
        </div>
      }
    >
      <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 border-y border-foreground/[0.06] bg-background px-4 py-2.5 sm:px-8">
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <FileTypeIcon entry={{ name: fileName, mode: '', modeBits: '', size: byteSize, isFile: true, isSymlink: false, mimetype: '', createdAt: null, modifiedAt: null }} size={16} />
          <SelectDropdown
            value={languageId}
            options={languageOptions}
            onChange={(val) => setLanguageId(val)}
            className="w-36 sm:w-44"
            buttonClassName="h-8 text-xs border-foreground/[0.06] bg-foreground/[0.02] hover:bg-foreground/[0.05] text-fg-secondary"
            menuClassName="max-h-[280px]"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            title={t('files.editorSearch')}
            aria-label={t('files.editorSearch')}
            onClick={() => editorRef.current?.openSearch()}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] text-fg-secondary transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <Search size={13} />
          </button>

          <button
            type="button"
            title={t('files.editorWordWrap')}
            aria-label={t('files.editorWordWrap')}
            onClick={() => setWordWrap((prev) => !prev)}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
              wordWrap
                ? 'border-[#FF5722]/40 bg-[#FF5722]/10 text-[#FF5722]'
                : 'border-foreground/[0.06] bg-foreground/[0.02] text-fg-secondary hover:bg-foreground/[0.06] hover:text-foreground'
            }`}
          >
            <WrapText size={13} />
          </button>

          <div className="inline-flex h-8 items-center rounded-lg border border-foreground/[0.06] bg-foreground/[0.02]">
            <button
              type="button"
              disabled={fontSize <= MIN_FONT_SIZE}
              title={t('files.editorFontDecrease')}
              aria-label={t('files.editorFontDecrease')}
              onClick={() => setFontSize((s) => Math.max(MIN_FONT_SIZE, s - 1))}
              className="flex h-full w-7 items-center justify-center text-fg-secondary hover:text-foreground disabled:opacity-40"
            >
              <Minus size={12} />
            </button>
            <span className="min-w-[2.2rem] text-center font-mono text-[11px] tabular-nums text-fg-dim">
              {fontSize}
            </span>
            <button
              type="button"
              disabled={fontSize >= MAX_FONT_SIZE}
              title={t('files.editorFontIncrease')}
              aria-label={t('files.editorFontIncrease')}
              onClick={() => setFontSize((s) => Math.min(MAX_FONT_SIZE, s + 1))}
              className="flex h-full w-7 items-center justify-center text-fg-secondary hover:text-foreground disabled:opacity-40"
            >
              <Plus size={12} />
            </button>
          </div>

          <button
            type="button"
            title={expanded ? t('files.editorCollapse') : t('files.editorExpand')}
            aria-label={expanded ? t('files.editorCollapse') : t('files.editorExpand')}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] text-fg-secondary transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
          >
            {expanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
        </div>
      </div>

      {isBinary && (
        <div className="flex shrink-0 items-center gap-2 border-b border-amber-500/25 bg-amber-500/10 px-4 py-2 text-xs text-amber-700 dark:text-amber-300 sm:px-8">
          <AlertTriangle size={14} className="shrink-0" />
          <span>{t('files.editorBinaryWarning')}</span>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-hidden">
        <CodeMirrorEditor
          ref={editorRef}
          value={content}
          languageId={languageId}
          dark={resolvedTheme === 'dark'}
          wordWrap={wordWrap}
          fontSize={fontSize}
          onChange={setContent}
          onSave={handleSave}
          onCursorChange={setCursor}
        />
      </div>
    </Drawer>
  );
}
