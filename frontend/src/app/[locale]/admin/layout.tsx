import { ScopedIntlProvider } from '@/components/i18n/ScopedIntlProvider';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <ScopedIntlProvider>{children}</ScopedIntlProvider>;
}
