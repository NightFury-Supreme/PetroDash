'use client';

import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import type { ServerSortKey, ServerSortState } from './serverSort';

interface ServersTableHeaderProps {
  gridCols: string;
  showRenewalCol: boolean;
  sort: ServerSortState | null;
  onSort: (key: ServerSortKey) => void;
  labels: {
    name: string;
    node: string;
    egg: string;
    status: string;
    renewal: string;
    cpu: string;
    memory: string;
    disk: string;
    action: string;
  };
}

function SortHeaderButton({
  label,
  sortKey,
  activeSort,
  onSort,
}: {
  label: string;
  sortKey: ServerSortKey;
  activeSort: ServerSortState | null;
  onSort: (key: ServerSortKey) => void;
}) {
  const isActive = activeSort?.key === sortKey;
  return (
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      aria-label={label}
      aria-pressed={isActive}
      className={`flex items-center gap-1 uppercase tracking-[0.13em] cursor-pointer transition-colors text-start ${
        isActive ? 'text-foreground/75' : 'text-foreground/20 hover:text-foreground/45'
      }`}
    >
      <span className="truncate">{label}</span>
      {isActive && activeSort.dir === 'asc' ? (
        <ArrowUp size={12} className="shrink-0 text-foreground" />
      ) : isActive && activeSort.dir === 'desc' ? (
        <ArrowDown size={12} className="shrink-0 text-foreground" />
      ) : (
        <ChevronsUpDown size={12} className="shrink-0 opacity-70" />
      )}
    </button>
  );
}

export function ServersTableHeader({
  gridCols,
  showRenewalCol,
  sort,
  onSort,
  labels,
}: ServersTableHeaderProps) {
  return (
    <div className={`hidden gap-4 ${gridCols} border-b border-foreground/[0.06] px-4 sm:px-6 pb-3 text-[9px] uppercase tracking-[0.13em] text-foreground/20 xl:grid`}>
      <SortHeaderButton label={labels.name} sortKey="name" activeSort={sort} onSort={onSort} />
      <SortHeaderButton label={labels.node} sortKey="node" activeSort={sort} onSort={onSort} />
      <SortHeaderButton label={labels.egg} sortKey="egg" activeSort={sort} onSort={onSort} />
      <SortHeaderButton label={labels.status} sortKey="status" activeSort={sort} onSort={onSort} />
      {showRenewalCol && (
        <SortHeaderButton label={labels.renewal} sortKey="renewal" activeSort={sort} onSort={onSort} />
      )}
      <SortHeaderButton label={labels.cpu} sortKey="cpu" activeSort={sort} onSort={onSort} />
      <SortHeaderButton label={labels.memory} sortKey="memory" activeSort={sort} onSort={onSort} />
      <SortHeaderButton label={labels.disk} sortKey="disk" activeSort={sort} onSort={onSort} />
      <span className="text-end">{labels.action}</span>
    </div>
  );
}
