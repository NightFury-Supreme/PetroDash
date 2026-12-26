'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Compartment, EditorState } from '@codemirror/state';
import {
  EditorView,
  crosshairCursor,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  rectangularSelection,
} from '@codemirror/view';
import {
  bracketMatching,
  defaultHighlightStyle,
  foldGutter,
  foldKeymap,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { highlightSelectionMatches, openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { oneDarkHighlightStyle } from '@codemirror/theme-one-dark';
import { loadLanguageExtension } from './editorLanguages';

export interface CursorPosition {
  line: number;
  col: number;
}

export interface CodeMirrorEditorHandle {
  openSearch: () => void;
  focus: () => void;
}

interface CodeMirrorEditorProps {
  value: string;
  languageId: string;
  dark: boolean;
  wordWrap: boolean;
  fontSize: number;
  onChange: (value: string) => void;
  onSave: () => void;
  onCursorChange: (pos: CursorPosition) => void;
}

function buildEditorTheme(dark: boolean, fontSize: number) {
  return EditorView.theme(
    {
      '&': {
        height: '100%',
        fontSize: `${fontSize}px`,
        backgroundColor: 'var(--background)',
        color: dark ? '#E5E7EB' : '#111111',
      },
      '&.cm-focused': { outline: 'none' },
      '.cm-scroller': {
        overflow: 'auto',
        backgroundColor: 'var(--background)',
        fontFamily: 'var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        lineHeight: '1.65',
      },
      '.cm-content': { padding: '12px 0', caretColor: '#FF5722' },
      '.cm-line': { padding: '0 16px 0 12px' },
      '.cm-gutters': {
        backgroundColor: 'var(--surface-1)',
        color: dark ? '#555555' : '#9CA3AF',
        borderRight: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(17,17,17,0.08)'}`,
      },
      '.cm-lineNumbers .cm-gutterElement': { minWidth: '48px', padding: '0 8px 0 20px' },
      '.cm-activeLineGutter': {
        backgroundColor: dark ? 'rgba(255,255,255,0.04)' : 'rgba(17,17,17,0.04)',
        color: dark ? '#D4D4D4' : '#27272A',
      },
      '.cm-activeLine': { backgroundColor: dark ? 'rgba(255,255,255,0.03)' : 'rgba(17,17,17,0.03)' },
      '.cm-cursor': { borderLeftColor: '#FF5722', borderLeftWidth: '2px' },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: dark ? 'rgba(255,87,34,0.2)' : 'rgba(255,87,34,0.16)',
      },
      '.cm-panels': {
        backgroundColor: 'var(--surface-2)',
        color: dark ? '#E5E7EB' : '#111111',
        borderBottom: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(17,17,17,0.08)'}`,
      },
      '.cm-search': { padding: '8px 24px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', fontSize: '12px' },
      '.cm-textfield': {
        backgroundColor: 'var(--background)',
        color: dark ? '#E5E7EB' : '#111111',
        border: `1px solid ${dark ? 'rgba(255,255,255,0.1)' : 'rgba(17,17,17,0.12)'}`,
        borderRadius: '6px',
        padding: '4px 8px',
        outline: 'none',
      },
      '.cm-textfield:focus': { borderColor: '#FF5722' },
      '.cm-button': {
        backgroundImage: 'none',
        backgroundColor: 'var(--surface-4)',
        color: dark ? '#E5E7EB' : '#111111',
        border: `1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(17,17,17,0.12)'}`,
        borderRadius: '6px',
        padding: '4px 10px',
        cursor: 'pointer',
      },
      '.cm-button:hover': { backgroundColor: 'var(--surface-hover)' },
      '.cm-foldGutter .cm-gutterElement': {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '18px',
        padding: '0',
        color: dark ? '#555555' : '#9CA3AF',
        cursor: 'pointer',
      },
      '.cm-foldGutter .cm-gutterElement:hover': { color: dark ? '#D4D4D4' : '#111111' },
      '.cm-matchingBracket': {
        backgroundColor: dark ? 'rgba(255,87,34,0.2)' : 'rgba(255,87,34,0.15)',
        outline: `1px solid ${dark ? 'rgba(255,87,34,0.45)' : 'rgba(255,87,34,0.4)'}`,
      },
    },
    { dark }
  );
}

export const CodeMirrorEditor = forwardRef<CodeMirrorEditorHandle, CodeMirrorEditorProps>(
  function CodeMirrorEditor(
    { value, languageId, dark, wordWrap, fontSize, onChange, onSave, onCursorChange },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    const langCompRef = useRef(new Compartment());
    const themeCompRef = useRef(new Compartment());
    const wrapCompRef = useRef(new Compartment());
    const onChangeRef = useRef(onChange);
    const onSaveRef = useRef(onSave);
    const onCursorRef = useRef(onCursorChange);
    const lastValueRef = useRef(value);
    const initialConfigRef = useRef({ value, dark, wordWrap, fontSize });

    onChangeRef.current = onChange;
    onSaveRef.current = onSave;
    onCursorRef.current = onCursorChange;

    useImperativeHandle(ref, () => ({
      openSearch: () => {
        if (viewRef.current) openSearchPanel(viewRef.current);
      },
      focus: () => {
        viewRef.current?.focus();
      },
    }));

    useEffect(() => {
      if (!containerRef.current) return;
      const initial = initialConfigRef.current;

      const state = EditorState.create({
        doc: initial.value,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightSpecialChars(),
          history(),
          foldGutter(),
          drawSelection(),
          dropCursor(),
          EditorState.allowMultipleSelections.of(true),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          rectangularSelection(),
          crosshairCursor(),
          highlightActiveLine(),
          highlightSelectionMatches(),
          search({ top: true }),
          langCompRef.current.of([]),
          wrapCompRef.current.of(initial.wordWrap ? EditorView.lineWrapping : []),
          themeCompRef.current.of([
            syntaxHighlighting(initial.dark ? oneDarkHighlightStyle : defaultHighlightStyle, { fallback: true }),
            buildEditorTheme(initial.dark, initial.fontSize),
          ]),
          keymap.of([
            {
              key: 'Mod-s',
              preventDefault: true,
              run: () => {
                onSaveRef.current();
                return true;
              },
            },
            indentWithTab,
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...searchKeymap,
            ...historyKeymap,
            ...foldKeymap,
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              const nextDoc = update.state.doc.toString();
              lastValueRef.current = nextDoc;
              onChangeRef.current(nextDoc);
            }
            if (update.selectionSet || update.docChanged) {
              const head = update.state.selection.main.head;
              const line = update.state.doc.lineAt(head);
              onCursorRef.current({ line: line.number, col: head - line.from + 1 });
            }
          }),
        ],
      });

      const view = new EditorView({ state, parent: containerRef.current });
      viewRef.current = view;
      lastValueRef.current = initial.value;

      return () => {
        view.destroy();
        viewRef.current = null;
      };
    }, []);

    useEffect(() => {
      const view = viewRef.current;
      if (!view || value === lastValueRef.current) return;
      lastValueRef.current = value;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
        selection: { anchor: 0 },
      });
    }, [value]);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: themeCompRef.current.reconfigure([
          syntaxHighlighting(dark ? oneDarkHighlightStyle : defaultHighlightStyle, { fallback: true }),
          buildEditorTheme(dark, fontSize),
        ]),
      });
    }, [dark, fontSize]);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: wrapCompRef.current.reconfigure(wordWrap ? EditorView.lineWrapping : []),
      });
    }, [wordWrap]);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      let cancelled = false;
      void loadLanguageExtension(languageId).then((ext) => {
        if (cancelled || viewRef.current !== view) return;
        view.dispatch({
          effects: langCompRef.current.reconfigure(ext ? [ext] : []),
        });
      });
      return () => {
        cancelled = true;
      };
    }, [languageId]);

    return <div ref={containerRef} dir="ltr" className="h-full w-full min-h-0 overflow-hidden" />;
  }
);
