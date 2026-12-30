"use client";

import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface AuthFieldProps {
  id?: string;
  label: string;
  name?: string;
  type?: string;
  value: string;
  placeholder?: string;
  error?: string;
  hint?: React.ReactNode;
  ariaDescribedBy?: string;
  ariaInvalid?: boolean;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  autoComplete?: string;
  className?: string;
  onBlur?: () => void;
  onChange: (value: string) => void;
}

export default function AuthField({
  id,
  label,
  name,
  type = 'text',
  value,
  placeholder,
  error,
  hint,
  ariaDescribedBy,
  ariaInvalid,
  required,
  minLength,
  maxLength,
  autoComplete,
  className = 'mb-4',
  onBlur,
  onChange,
}: AuthFieldProps) {
  const tCommon = useTranslations('Common');
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const isPassword = type === 'password';
  const [showPassword, setShowPassword] = useState(false);
  const resolvedType = isPassword && showPassword ? 'text' : type;
  const invalid = Boolean(error) || Boolean(ariaInvalid);
  const describedBy = [error ? errorId : null, ariaDescribedBy || null].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`block ${className}`}>
      <label htmlFor={inputId} className="block text-[11px] font-medium text-fg-dim mb-1.5 uppercase tracking-wider">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          className={`w-full h-[42px] rounded-[7px] px-[13px] ${isPassword ? 'pe-11' : ''} bg-surface-1 border outline-none text-fg-secondary text-[13px] placeholder:text-fg-faint transition-colors focus:bg-surface-3 focus-visible:ring-2 focus-visible:ring-[#FF5722]/70 ${
            invalid ? 'border-red-500/50 focus:border-red-500' : 'border-line-subtle focus:border-line-focus'
          }`}
          name={name}
          type={resolvedType}
          value={value}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          autoComplete={autoComplete}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onBlur={onBlur}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? tCommon('hidePassword') : tCommon('showPassword')}
            aria-pressed={showPassword}
            className="absolute inset-y-0 end-0 flex w-11 items-center justify-center rounded-e-[7px] text-fg-dim transition-colors hover:text-fg-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5722] focus-visible:text-foreground"
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
      {error ? (
        <span id={errorId} role="alert" className="block mt-1.5 text-[11px] text-red-600 dark:text-red-400">
          {error}
        </span>
      ) : hint}
    </div>
  );
}
