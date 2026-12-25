'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';

export type FileMenuItem =
  | {
      key: string;
      divider: true;
    }
  | {
      key: string;
      divider?: false;
      label: string;
      icon?: React.ReactNode;
      disabled?: boolean;
      danger?: boolean;
      checked?: boolean;
      title?: string;
      onSelect: () => void;
    };

export interface FileMenuPosition {
  anchorRect?: DOMRect;
  point?: { x: number; y: number };
  align?: 'start' | 'end';
}

interface FileActionMenuProps {
  open: boolean;
  position: FileMenuPosition | null;
  items: FileMenuItem[];
  onClose: () => void;
  widthClass?: string;
}

export function FileActionMenu({
  open,
  position,
  items,
  onClose,
  widthClass = 'min-w-[188px]',
}: FileActionMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const [portalReady, setPortalReady] = useState(false);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useLayoutEffect(() => {
    if (!open || !position) {
      setCoords(null);
      return;
    }
    const el = menuRef.current;
    const width = el?.offsetWidth || 196;
    const height = el?.offsetHeight || 220;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 8;

    let left = pad;
    let top = pad;

    if (position.point) {
      left = position.point.x;
      top = position.point.y;
    } else if (position.anchorRect) {
      const rect = position.anchorRect;
      left = position.align === 'end' ? rect.right - width : rect.left;
      top = rect.bottom + 4;
      if (top + height > vh - pad && rect.top - height - 4 >= pad) {
        top = rect.top - height - 4;
      }
    }

    if (left + width > vw - pad) left = vw - width - pad;
    if (left < pad) left = pad;
    if (top + height > vh - pad) top = vh - height - pad;
    if (top < pad) top = pad;

    setCoords({ top, left });
  }, [open, position, items.length]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    const handleViewport = () => onClose();

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', handleViewport, true);
    window.addEventListener('resize', handleViewport);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', handleViewport, true);
      window.removeEventListener('resize', handleViewport);
    };
  }, [open, onClose]);

  if (!open || !position || !portalReady) return null;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      style={{
        top: coords ? `${coords.top}px` : '-9999px',
        left: coords ? `${coords.left}px` : '-9999px',
      }}
      className={`fixed z-[120] ${widthClass} rounded-lg border border-line bg-surface-3 p-1 shadow-xl`}
    >
      {items.map((item) => {
        if (item.divider) {
          return <div key={item.key} className="my-1 border-t border-line" />;
        }
        const toneClass = item.danger
          ? 'text-red-500 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400'
          : 'text-foreground/80 hover:bg-foreground/10 hover:text-foreground';
        return (
          <button
            key={item.key}
            type="button"
            role="menuitem"
            title={item.title}
            disabled={item.disabled}
            onClick={() => {
              if (item.disabled) return;
              onClose();
              item.onSelect();
            }}
            className={`flex h-8 w-full items-center gap-2.5 rounded px-2.5 text-start text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${toneClass}`}
          >
            {item.icon && <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">{item.icon}</span>}
            <span className="flex-1 truncate">{item.label}</span>
            {item.checked && <Check size={13} className="shrink-0 text-[#FF5722]" />}
          </button>
        );
      })}
    </div>,
    document.body
  );
}
