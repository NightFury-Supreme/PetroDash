import React from 'react';

export interface AdminSideItemProps {
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  label: string;
  active?: boolean;
  danger?: boolean;
  success?: boolean;
  onClick: () => void;
}

export function AdminSideItem({
  icon: Icon,
  label,
  active,
  danger,
  success,
  onClick,
}: AdminSideItemProps) {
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
        transition-colors
        focus-visible:outline-none
        focus-visible:ring-1
        focus-visible:ring-foreground/30

        ${
          active
            ? danger
              ? "bg-red-500/10 text-red-500"
              : success
              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "bg-foreground/10 text-foreground"
            : danger
            ? "text-red-600 dark:text-red-400 hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-300"
            : success
            ? "text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-300"
            : "text-fg-dim hover:bg-foreground/5 hover:text-fg-body"
        }
      `}
    >
      {Icon && <Icon size={17} strokeWidth={1.75} className="shrink-0" />}
      <span className="truncate">{label}</span>
    </button>
  );
}
