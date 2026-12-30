import React from 'react';

export interface SecurityItemProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  status?: React.ReactNode;
  onAction?: () => void;
}

export function SecurityItem({ icon, title, description, action, status, onAction }: SecurityItemProps) {
  return (
    <div className="px-4 sm:px-5 py-4 transition-colors duration-150 hover:bg-foreground/[0.02]">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center text-fg-secondary">
            {React.isValidElement(icon)
              ? React.cloneElement(icon as React.ReactElement<{ size?: number }>, { size: 16 })
              : icon}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-fg-secondary">{title}</p>
            <p className="mt-0.5 break-words text-xs text-fg-dim">{description}</p>
          </div>
        </div>
        {(status || action) && (
          <div className="flex shrink-0 items-center justify-end gap-2">
            {status && (typeof status === 'string' ? <span className="shrink-0 rounded border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">{status}</span> : status)}
            {action && (
              typeof action === 'string' ? (
                <button type="button" onClick={onAction} className="shrink-0 whitespace-nowrap h-8 md:h-9 rounded-lg border border-line bg-surface-5 px-3 md:px-4 text-xs font-medium text-fg-secondary hover:bg-surface-card transition-all duration-150 active:scale-[0.98]">
                  {action}
                </button>
              ) : action
            )}
          </div>
        )}
      </div>
    </div>
  );
}
