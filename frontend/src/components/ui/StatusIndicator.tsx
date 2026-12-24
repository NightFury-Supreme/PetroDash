import React from 'react';

type StatusType = 
  | 'active' | 'success' | 'online' | 'completed' | 'resolved' | 'enabled' | 'paid' | 'recommended'
  | 'inactive' | 'error' | 'offline' | 'banned' | 'suspended' | 'disabled' | 'closed' | 'failed'
  | 'pending' | 'warning' | 'starting' | 'installing' | 'processing' | 'open' | 'refunded' | 'expired'
  | 'neutral' | 'unknown' | 'system' | 'user' | 'info' | 'created' | 'voided';

interface StatusIndicatorProps {
  status: StatusType | string;
  label?: string; // Optional custom text to display instead of the default translated status
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

const statusColors: Record<string, string> = {
  active: 'text-status-success',
  success: 'text-status-success',
  online: 'text-status-success',
  completed: 'text-status-success',
  resolved: 'text-status-success',
  enabled: 'text-status-success',
  paid: 'text-status-success',
  recommended: 'text-status-success',

  inactive: 'text-status-danger',
  error: 'text-status-danger',
  offline: 'text-status-danger',
  banned: 'text-status-danger',
  suspended: 'text-status-danger',
  disabled: 'text-status-danger',
  closed: 'text-status-danger',
  failed: 'text-status-danger',

  pending: 'text-status-warning',
  warning: 'text-status-warning',
  starting: 'text-status-warning',
  installing: 'text-status-warning',
  processing: 'text-status-warning',
  open: 'text-status-warning',
  refunded: 'text-status-warning',
  expired: 'text-status-warning',

  info: 'text-status-info',
  created: 'text-status-info',

  neutral: 'text-fg-dim',
  unknown: 'text-fg-dim',
  system: 'text-fg-dim',
  user: 'text-fg-dim',
  voided: 'text-fg-dim',
};

const sizeStyles: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'text-[10px]',
  md: 'text-xs',
  lg: 'text-sm',
};

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({
  status,
  label,
  className = '',
  size = 'md',
}) => {
  const normalizedStatus = status?.toLowerCase() || 'unknown';
  const textColor = statusColors[normalizedStatus] || statusColors.unknown;
  const sizeClass = sizeStyles[size] || sizeStyles.md;
  
  // If label is not provided, we capitalize the status (for simple fallback if translation isn't passed in label)
  const displayText = label || (status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Unknown');

  return (
    <span className={`font-medium ${sizeClass} ${textColor} ${className}`}>
      {displayText}
    </span>
  );
};

export default StatusIndicator;
