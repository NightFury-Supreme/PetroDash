'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import LanguageSwitcher from '@/components/auth/layout/LanguageSwitcher';
import { ThemeToggle } from '@/components/theme';
import { Bell } from 'lucide-react';

export default function Topbar() {
  const t = useTranslations('Common');

  return (
    <div className="flex justify-between items-center px-4 sm:px-6 pt-4 sm:pt-6 -mb-2 sm:-mb-3 relative z-10">
      <div></div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="text-fg-dim hover:text-fg-secondary transition-colors bg-transparent rounded-lg p-2 relative"
          title={t('notifications')}
          aria-label={t('notifications')}
        >
          <Bell size={18} />
          <span className="absolute top-1.5 end-1.5 w-2 h-2 bg-[#FF5722] rounded-full border-[1.5px] border-background"></span>
        </button>
        <ThemeToggle align="right" direction="down" variant="ghost" />
        <div className="ms-1">
          <LanguageSwitcher align="right" direction="down" variant="ghost" />
        </div>
      </div>
    </div>
  );
}
