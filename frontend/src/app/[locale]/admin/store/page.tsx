'use client';

import { useEffect } from 'react';
import { useRouter } from '@/i18n/routing';

export default function AdminStoreRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/admin/billing');
  }, [router]);

  return null;
}
