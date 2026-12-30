'use client';

import { useEffect, useRef } from 'react';
import type { ServerFileEntry } from '@/hooks/server/manage';

interface UseFileSelectionOptions {
  visibleEntries: ServerFileEntry[];
  selectedEntries: ServerFileEntry[];
  selected: Set<string>;
  disabled: boolean;
  actionsDisabled: boolean;
  canPaste: boolean;
  onSetSelected: React.Dispatch<React.SetStateAction<Set<string>>>;
  onCut: () => void;
  onPaste: () => void;
  onDelete: () => void;
  onRename: (entry: ServerFileEntry) => void;
  onOpen: (entry: ServerFileEntry) => void;
}

export function useFileSelection({
  visibleEntries,
  selectedEntries,
  selected,
  disabled,
  actionsDisabled,
  canPaste,
  onSetSelected,
  onCut,
  onPaste,
  onDelete,
  onRename,
  onOpen,
}: UseFileSelectionOptions) {
  const anchorIndexRef = useRef<number | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        onSetSelected(new Set(visibleEntries.map((item) => item.name)));
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x' && selectedEntries.length > 0 && !actionsDisabled) {
        e.preventDefault();
        onCut();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && canPaste && !actionsDisabled) {
        e.preventDefault();
        onPaste();
      } else if (e.key === 'Escape' && selected.size > 0) {
        onSetSelected(new Set());
        anchorIndexRef.current = null;
      } else if (e.key === 'Delete' && selectedEntries.length > 0 && !actionsDisabled) {
        onDelete();
      } else if (e.key === 'F2' && selectedEntries.length === 1 && !actionsDisabled) {
        e.preventDefault();
        onRename(selectedEntries[0]);
      } else if (e.key === 'Enter' && selectedEntries.length === 1) {
        if (target && target.closest('button, a, select, [role="menuitem"]')) return;
        e.preventDefault();
        onOpen(selectedEntries[0]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [actionsDisabled, canPaste, disabled, onCut, onDelete, onOpen, onPaste, onRename, onSetSelected, selected.size, selectedEntries, visibleEntries]);

  const selectRow = (index: number, entry: ServerFileEntry, e: React.MouseEvent) => {
    if (e.shiftKey && anchorIndexRef.current !== null) {
      const start = Math.min(anchorIndexRef.current, index);
      const end = Math.max(anchorIndexRef.current, index);
      const range = visibleEntries.slice(start, end + 1).map((item) => item.name);
      onSetSelected((prev) => (e.ctrlKey || e.metaKey ? new Set([...prev, ...range]) : new Set(range)));
      return;
    }
    anchorIndexRef.current = index;
    if (e.ctrlKey || e.metaKey) {
      onSetSelected((prev) => {
        const next = new Set(prev);
        if (next.has(entry.name)) next.delete(entry.name);
        else next.add(entry.name);
        return next;
      });
      return;
    }
    onSetSelected(new Set([entry.name]));
  };

  const clearSelection = () => {
    onSetSelected(new Set());
    anchorIndexRef.current = null;
  };

  const selectSingle = (name: string, index: number) => {
    onSetSelected(new Set([name]));
    anchorIndexRef.current = index;
  };

  return { selectRow, clearSelection, selectSingle };
}
