import { ScopedIntlProvider } from '@/components/i18n/ScopedIntlProvider';
import { ROOT_NAMESPACES } from '@/i18n/messageScopes';

const NAMESPACES = [...ROOT_NAMESPACES, 'Tickets', 'Shop'] as const;

export default function TicketsLayout({ children }: { children: React.ReactNode }) {
  return <ScopedIntlProvider namespaces={NAMESPACES}>{children}</ScopedIntlProvider>;
}
