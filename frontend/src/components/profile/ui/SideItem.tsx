import React from 'react';

export interface SideItemProps {
  icon?: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  label: string;
  active?: boolean;
  danger?: boolean;
  onClick: () => void;
}

export function SideItem({ icon: Icon, label, active, danger, onClick }: SideItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`
        group
        relative
        flex
        w-full
        items-center
        gap-3
        rounded-lg
        px-2.5
        py-2
        text-left
        text-sm
        transition-colors
        focus-visible:outline-none
        focus-visible:ring-1
        focus-visible:ring-foreground/30

        ${
          active
            ? danger 
                ? "bg-red-500/10 text-red-500" 
                : "bg-foreground/10 text-foreground"
            : danger
                ? "text-red-500/50 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                : "text-fg-dim hover:bg-foreground/5 hover:text-fg-body"
        }
      `}
    >
      {Icon && <Icon size={17} strokeWidth={1.75} className="shrink-0" />}
      <span className="truncate">{label}</span>
    </button>
  );
}
