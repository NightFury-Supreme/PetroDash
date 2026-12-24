'use client';

import React from 'react';
import { Link } from '@/i18n/routing';
import { useTranslations } from 'next-intl';
import { ArrowLeft, Server } from 'lucide-react';

export default function EditServerHeader() {
  const t = useTranslations('admin.servers');

  return (
    <div className="flex items-center gap-3 mb-8">
      <Link href="/admin/servers" className="p-2 rounded-lg text-fg-dim hover:text-foreground hover:bg-surface-4 transition-colors">
        <ArrowLeft size={18} />
      </Link>
      <div className="w-12 h-12 sm:w-16 sm:h-16 bg-surface rounded-2xl flex items-center justify-center shadow-lg">
        <Server className="text-foreground" size={24} />
      </div>
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold">{t('editServerTitle')}</h1>
        <p className="text-fg-muted text-base sm:text-lg">{t('updateConfigSubtitle')}</p>
      </div>
    </div>
  );
}

export { EditServerHeader };
