import type { useFormatter } from "next-intl";

type FormatterInstance = ReturnType<typeof useFormatter>;

export function formatShortDateIso(
  dateIso: string | undefined,
  fallbackDay: string,
  format: FormatterInstance
): string {
  if (!dateIso) return fallbackDay;
  const parsed = new Date(`${dateIso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return fallbackDay;
  return format.dateTime(parsed, { month: "short", day: "numeric", timeZone: "UTC" });
}

export function localizeChartDays<T extends { day: string; dateIso?: string }>(
  rows: T[] | undefined,
  format: FormatterInstance
): T[] {
  if (!rows || rows.length === 0) return [];
  return rows.map((row) => ({
    ...row,
    day: formatShortDateIso(row.dateIso, row.day, format),
  }));
}

export function formatDurationMs(
  ms: number | undefined,
  fallback: string | undefined,
  format: FormatterInstance
): string {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return fallback || "—";
  if (ms <= 0) return fallback || "—";
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${format.number(minutes)}m`;
  const hours = minutes / 60;
  if (hours < 24) return `${format.number(hours, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}h`;
  return `${format.number(hours / 24, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}d`;
}
