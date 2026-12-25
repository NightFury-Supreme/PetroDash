'use client';

import { useParams } from '@/i18n/routing';
import { ServerManageView } from '@/components/server/manage';

export default function ServerManageLayout({ children }: { children: React.ReactNode }) {
  const { id } = useParams() as { id: string };
  return (
    <>
      <ServerManageView mode="member" serverId={id} />
      {children}
    </>
  );
}
