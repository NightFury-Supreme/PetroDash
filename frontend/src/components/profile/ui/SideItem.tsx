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
        shrink-0
        whitespace-nowrap
        lg:w-full
        lg:shrink
        items-center
        gap-2.5
        lg:gap-3
        rounded-lg
        px-2.5
        py-2
        text-start
        text-sm
        transition-all
        duration-200
        ease-out
        active:scale-[0.98]
        focus-visible:outline-none
        focus-visible:ring-1
        focus-visible:ring-foreground/30

        ${
          active
            ? danger
                ? "bg-red-500/10 text-red-500 font-medium"
                : "bg-foreground/10 text-foreground font-medium"
            : danger
                ? "text-red-500/70 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                : "text-fg-dim hover:bg-foreground/5 hover:text-fg-body"
        }
      `}
    >
      {Icon && <Icon size={17} strokeWidth={1.75} className="shrink-0" />}
      <span className="truncate">{label}</span>
    </button>
  );
}
