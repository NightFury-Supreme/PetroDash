import type { AbstractIntlMessages } from 'next-intl';

export const NOT_FOUND_NAMESPACES = [
  'Common',
  'Auth',
  'Legal',
  'ErrorState',
  'Footer',
  'AdConsent',
  'Dashboard',
] as const;

export const ROOT_NAMESPACES = [
  'Common',
  'Auth',
  'Legal',
  'Banned',
  'ErrorState',
  'ErrorBackend',
  'GlobalErrors',
  'BackendErrors',
  'Nav',
  'Footer',
  'AdBlocker',
  'AdConsent',
  'UI',
  'Dashboard',
  'ServerManage',
  'Profile',
] as const;

export function pickNamespaces(
  messages: AbstractIntlMessages,
  namespaces: readonly string[]
): AbstractIntlMessages {
  const result: AbstractIntlMessages = {};
  for (const ns of namespaces) {
    if (Object.prototype.hasOwnProperty.call(messages, ns)) {
      result[ns] = messages[ns];
    }
  }
  return result;
}
