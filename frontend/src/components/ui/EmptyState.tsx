import React from 'react';

interface EmptyStateProps {
  icon: React.ElementType;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div className={`flex flex-col items-center justify-center px-4 py-20 text-center ${className}`}>
      <Icon size={36} className="mb-4 text-foreground/30" strokeWidth={1.5} />
      <p className="text-sm font-medium text-foreground/70">{title}</p>
      {description && <p className="mt-1 max-w-sm text-xs text-foreground/40">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
