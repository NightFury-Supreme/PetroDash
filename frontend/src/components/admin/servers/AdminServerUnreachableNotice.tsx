'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { WifiOff } from 'lucide-react';

export function AdminServerUnreachableNotice() {
  const t = useTranslations('admin.servers');

  return (
    <div className="border-s-2 border-amber-500 ps-4 py-1">
      <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
        <WifiOff size={15} className="shrink-0" />
        <p className="text-sm font-semibold">{t('serverUnreachable')}</p>
      </div>
      <p className="mt-1.5 text-xs text-fg-dim leading-relaxed">
        {t('serverUnreachableDesc')}
      </p>
    </div>
  );
}
