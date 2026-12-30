'use client';

import React from 'react';
import { User, Shield, Cpu, Headphones } from 'lucide-react';
import { useMessages } from 'next-intl';

export type RankType = 'admin' | 'staff' | 'user' | 'system' | string;
export type BadgeSize = 'sm' | 'md' | 'lg';

export interface RankBadgeProps {
  rank: RankType;
  size?: BadgeSize;
  className?: string;
  showIcon?: boolean;
  children?: React.ReactNode;
}

const SIZE_STYLES: Record<BadgeSize, string> = {
  sm: 'px-1.5 py-0.5 text-[10px]',
  md: 'px-2 py-1 text-xs',
  lg: 'px-2.5 py-1 text-sm',
};

export function RankBadge({
  rank,
  size = 'md',
  className = '',
  showIcon = true,
  children,
}: RankBadgeProps) {
  const messages = useMessages() as Record<string, unknown> | undefined;
  const commonMessages = messages?.Common as Record<string, unknown> | undefined;

  if (!rank && !children) return null;

  const normalizedRank = String(rank || '').toLowerCase();

  let colorClass = 'bg-foreground/5 text-foreground/40';
  let label = String(rank || '');
  label = label.charAt(0).toUpperCase() + label.slice(1).toLowerCase();
  let IconComponent: React.ComponentType<{
    size?: number;
    className?: string;
    strokeWidth?: number;
  }> = User;

  if (normalizedRank === 'admin' || normalizedRank === 'administrator') {
    colorClass = 'bg-[#FF5722]/10 text-[#FF5722]';
    label = typeof commonMessages?.admin === 'string' ? commonMessages.admin : 'Admin';
    IconComponent = Shield;
  } else if (normalizedRank === 'staff') {
    colorClass = 'bg-sky-500/10 text-sky-600 dark:text-sky-400';
    label = typeof commonMessages?.staff === 'string' ? commonMessages.staff : 'Staff';
    IconComponent = Headphones;
  } else if (normalizedRank === 'user') {
    colorClass = 'bg-status-success/10 text-status-success';
    label = typeof commonMessages?.user === 'string' ? commonMessages.user : 'User';
    IconComponent = User;
  } else if (normalizedRank === 'system') {
    colorClass = 'bg-foreground/5 text-foreground/40';
    label = typeof commonMessages?.system === 'string' ? commonMessages.system : 'System';
    IconComponent = Cpu;
  }

  const iconSize = size === 'sm' ? 10 : size === 'lg' ? 14 : 12;
  const sizeClass = SIZE_STYLES[size] || SIZE_STYLES.md;

  return (
    <span
      className={`inline-flex items-center justify-center gap-1.5 rounded font-normal whitespace-nowrap shrink-0 transition-colors ${sizeClass} ${colorClass} ${className}`.trim()}
    >
      {showIcon && <IconComponent size={iconSize} strokeWidth={1} className="shrink-0" />}
      <span>{children || label}</span>
    </span>
  );
}

export { RankBadge as RoleBadge };
export default RankBadge;

