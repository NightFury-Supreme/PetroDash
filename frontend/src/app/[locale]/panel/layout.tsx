import { ScopedIntlProvider } from '@/components/i18n/ScopedIntlProvider';
import { ROOT_NAMESPACES } from '@/i18n/messageScopes';

const NAMESPACES = [...ROOT_NAMESPACES, 'Panel'] as const;

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return <ScopedIntlProvider namespaces={NAMESPACES}>{children}</ScopedIntlProvider>;
}
