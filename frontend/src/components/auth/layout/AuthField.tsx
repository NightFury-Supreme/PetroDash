"use client";

interface AuthFieldProps {
  label: string;
  type?: string;
  value: string;
  placeholder?: string;
  error?: string;
  onChange: (value: string) => void;
}

export default function AuthField({ label, type = 'text', value, placeholder, error, onChange }: AuthFieldProps) {
  return (
    <label className="block mb-4">
      <span className="block text-[11px] font-medium text-fg-dim mb-1.5 uppercase tracking-wider">{label}</span>
      <input
        className={`w-full h-[42px] rounded-[7px] px-[13px] bg-surface-1 border outline-none text-fg-secondary text-[13px] placeholder:text-fg-faint transition-colors focus:bg-surface-3 ${
          error ? 'border-red-500/50 focus:border-red-500' : 'border-line-subtle focus:border-line-focus'
        }`}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
      {error && <span className="block mt-1.5 text-[11px] text-red-600 dark:text-red-400">{error}</span>}
    </label>
  );
}
