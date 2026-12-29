'use client';

import React, { useState } from 'react';
import { RotateCw, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

export interface SecretInputProps {
  value?: string;
  configured?: boolean;
  onChange: (value: string | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  variant?: 'settings' | 'drawer';
}

export function SecretInput({
  value,
  configured = false,
  onChange,
  placeholder,
  disabled = false,
  className = '',
  variant = 'settings',
}: SecretInputProps) {
  const tCommon = useTranslations('Common');
  const [rotating, setRotating] = useState(false);
  const [prevValue, setPrevValue] = useState(value);
  const [prevConfigured, setPrevConfigured] = useState(configured);

  if (prevValue !== value || prevConfigured !== configured) {
    const clearedAfterSave = Boolean(prevValue) && value === undefined && configured;
    const newlyConfigured = !prevConfigured && configured;
    setPrevValue(value);
    setPrevConfigured(configured);
    if (clearedAfterSave || newlyConfigured || !configured) {
      setRotating(false);
    }
  }

  const isLocked = configured && !rotating;
  const isDrawer = variant === 'drawer';

  const containerSurface = isDrawer
    ? 'border-line-subtle bg-surface-5'
    : 'border-foreground/[0.06] bg-foreground/[0.02]';
  const focusSurface = isDrawer
    ? 'focus-within:border-[#FF5722]/50'
    : 'focus-within:border-[#FF5722]/60 focus-within:bg-foreground/[0.04]';
  const buttonDivider = isDrawer ? 'border-line-subtle' : 'border-foreground/[0.06]';

  return (
    <div
      className={`flex items-stretch w-full overflow-hidden rounded-lg border transition-colors ${containerSurface} ${
        !isLocked ? focusSurface : ''
      } ${disabled ? 'opacity-50' : ''} ${className}`}
    >
      <input
        type={isLocked ? 'text' : 'password'}
        autoComplete={isLocked ? 'off' : 'new-password'}
        readOnly={isLocked}
        value={isLocked ? '••••••••••••••••••••••••' : (value ?? '')}
        placeholder={isLocked ? undefined : placeholder}
        disabled={disabled}
        autoFocus={rotating}
        onChange={(e) => {
          if (isLocked) return;
          onChange(e.target.value);
        }}
        className={`min-w-0 flex-1 bg-transparent px-4 py-2.5 text-sm outline-none disabled:cursor-not-allowed ${
          isLocked
            ? 'cursor-default text-fg-subtle select-none tracking-widest'
            : isDrawer
              ? 'text-foreground placeholder:text-fg-dim'
              : 'text-fg-secondary placeholder:text-fg-dim'
        }`}
      />
      {isLocked && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => setRotating(true)}
          className={`shrink-0 flex items-center gap-1.5 border-s ${buttonDivider} bg-foreground/[0.05] px-4 text-xs font-medium text-fg-secondary hover:bg-foreground/[0.1] hover:text-foreground transition-colors disabled:cursor-not-allowed`}
        >
          <RotateCw size={12} />
          {tCommon('rotate')}
        </button>
      )}
      {rotating && configured && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setRotating(false);
            onChange(undefined);
          }}
          className={`shrink-0 flex items-center gap-1 border-s ${buttonDivider} bg-foreground/[0.05] px-4 text-xs font-medium text-fg-dim hover:bg-foreground/[0.1] hover:text-foreground transition-colors disabled:cursor-not-allowed`}
        >
          <X size={12} />
          {tCommon('cancel')}
        </button>
      )}
    </div>
  );
}
