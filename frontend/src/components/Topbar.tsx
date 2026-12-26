'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import LanguageSwitcher from '@/components/auth/layout/LanguageSwitcher';
import { ThemeToggle } from '@/components/theme';
import { Menu } from 'lucide-react';

interface TopbarProps {
  onMenuClick?: () => void;
  isMenuOpen?: boolean;
}

export default function Topbar({ onMenuClick, isMenuOpen = false }: TopbarProps) {
  const tNav = useTranslations('Nav');

  return (
    <div className="flex items-center justify-between md:justify-end gap-2 px-3 sm:px-6 pt-3 sm:pt-6 -mb-2 sm:-mb-3 relative z-10 min-w-0">
      {onMenuClick ? (
        <button
          type="button"
          onClick={onMenuClick}
          aria-label={tNav('expandSidebar')}
          aria-expanded={isMenuOpen}
          aria-controls="app-sidebar"
          className="md:hidden text-fg-dim hover:text-fg-secondary transition-colors bg-transparent rounded-lg p-1.5 shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#FF5722]"
        >
          <Menu size={20} />
        </button>
      ) : (
        <div className="md:hidden" />
      )}
      <div className="flex items-center justify-end gap-1 sm:gap-2 max-w-full min-w-0">
        <ThemeToggle align="right" direction="down" variant="ghost" />
        <div className="sm:ms-1 min-w-0">
          <LanguageSwitcher align="right" direction="down" variant="ghost" />
        </div>
      </div>
    </div>
  );
}
