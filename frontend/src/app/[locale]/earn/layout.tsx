import { ScopedIntlProvider } from '@/components/i18n/ScopedIntlProvider';
import { ROOT_NAMESPACES } from '@/i18n/messageScopes';

const NAMESPACES = [...ROOT_NAMESPACES, 'Earn', 'Shop'] as const;

export default function EarnLayout({ children }: { children: React.ReactNode }) {
  return <ScopedIntlProvider namespaces={NAMESPACES}>{children}</ScopedIntlProvider>;
}
