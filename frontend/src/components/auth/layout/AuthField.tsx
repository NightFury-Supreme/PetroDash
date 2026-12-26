"use client";

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface AuthFieldProps {
  label: string;
  name?: string;
  type?: string;
  value: string;
  placeholder?: string;
  error?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  autoComplete?: string;
  onBlur?: () => void;
  onChange: (value: string) => void;
}

export default function AuthField({
  label,
  name,
  type = 'text',
  value,
  placeholder,
  error,
  required,
  minLength,
  maxLength,
  autoComplete,
  onBlur,
  onChange,
}: AuthFieldProps) {
  const isPassword = type === 'password';
  const [showPassword, setShowPassword] = useState(false);
  const resolvedType = isPassword && showPassword ? 'text' : type;

  return (
    <label className="block mb-4">
      <span className="block text-[11px] font-medium text-fg-dim mb-1.5 uppercase tracking-wider">{label}</span>
      <div className="relative">
        <input
          className={`w-full h-[42px] rounded-[7px] px-[13px] ${isPassword ? 'pe-10' : ''} bg-surface-1 border outline-none text-fg-secondary text-[13px] placeholder:text-fg-faint transition-colors focus:bg-surface-3 ${
            error ? 'border-red-500/50 focus:border-red-500' : 'border-line-subtle focus:border-line-focus'
          }`}
          name={name}
          type={resolvedType}
          value={value}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          autoComplete={autoComplete}
          onBlur={onBlur}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-pressed={showPassword}
            className="absolute inset-y-0 end-0 flex w-10 items-center justify-center text-fg-dim transition-colors hover:text-fg-secondary focus:outline-none focus-visible:text-foreground"
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
      {error && <span className="block mt-1.5 text-[11px] text-red-600 dark:text-red-400">{error}</span>}
    </label>
  );
}
