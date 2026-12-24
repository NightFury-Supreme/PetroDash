import React from "react";

export function SummaryItem({
  icon,
  label,
  value,
  suffix,
  accent = false,
  loading = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  suffix: string;
  accent?: boolean;
  loading?: boolean;
}) {
  return (
    <div className="flex items-center gap-4 px-5 py-5 sm:border-r sm:border-foreground/[0.06] last:border-r-0">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
          accent ? "bg-orange-500/[0.07]" : "bg-foreground/[0.05]"
        }`}
      >
        {React.cloneElement(icon as React.ReactElement<{ className?: string }>, {
          className: accent ? "text-orange-600 dark:text-orange-400" : "text-foreground/40",
        })}
      </div>

      <div>
        <p className="text-[10px] uppercase tracking-[0.12em] text-foreground/20">
          {label}
        </p>

        <div className="mt-1 flex items-baseline gap-1.5">
          {loading ? (
            <div className="h-8 w-16 rounded-md bg-foreground/[0.04] animate-pulse" />
          ) : (
            <>
              <span
                className={`text-2xl font-semibold ${
                  accent ? "text-orange-600 dark:text-orange-400" : "text-foreground"
                }`}
              >
                {value}
              </span>
              <span className="text-[10px] text-foreground/20">{suffix}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
