import { ScopedIntlProvider } from '@/components/i18n/ScopedIntlProvider';
import { ROOT_NAMESPACES } from '@/i18n/messageScopes';

const NAMESPACES = [...ROOT_NAMESPACES, 'Shop', 'AdminSettings'] as const;

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return <ScopedIntlProvider namespaces={NAMESPACES}>{children}</ScopedIntlProvider>;
}
