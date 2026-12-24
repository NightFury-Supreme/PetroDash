import type { TicketUpdateData } from './useTicketStream';

const TERMINAL_TICKET_ERRORS = new Set([
  'ERR_TICKET_NOT_FOUND',
  'ERR_TICKET_DELETED',
  'ERR_TICKET_FORBIDDEN',
  'ERR_UNAUTHORIZED',
]);

export function isTerminalTicketError(code: string | null | undefined): boolean {
  return Boolean(code && TERMINAL_TICKET_ERRORS.has(code));
}

export function resolveTicketParamId(id: string): string {
  return Array.isArray(id) ? id[0] || '' : typeof id === 'string' ? id.trim() : '';
}

export function appendUniqueMessage<T extends { id: string }>(prev: T[], nextMsg: T): T[] | null {
  if (prev.some((m) => m.id === nextMsg.id)) return null;
  return [...prev, nextMsg];
}

export function prependUniqueMessages<T extends { id: string }>(prev: T[], incoming: T[]): T[] {
  const existingIds = new Set(prev.map((m) => m.id));
  const uniqueIncoming = incoming.filter((m) => !existingIds.has(m.id));
  return [...uniqueIncoming, ...prev];
}

export function deduplicateMessages<T extends { id: string }>(messages: T[]): T[] {
  const seen = new Set<string>();
  return messages.filter((msg) => {
    if (seen.has(msg.id)) return false;
    seen.add(msg.id);
    return true;
  });
}

export function mergeTicketUpdate<T extends object>(
  prev: T,
  data: TicketUpdateData,
  extra?: Partial<T>
): T {
  return {
    ...prev,
    ...(data.status ? { status: data.status } : {}),
    ...(data.priority ? { priority: data.priority } : {}),
    ...(data.deletedByUser !== undefined ? { deletedByUser: data.deletedByUser } : {}),
    ...(data.updatedAt ? { updatedAt: data.updatedAt } : {}),
    ...extra,
  };
}
