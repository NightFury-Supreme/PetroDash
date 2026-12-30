export type TimerUnit = 'hours' | 'days';

export function splitHours(hours: number): { value: number; unit: TimerUnit } {
  if (hours >= 24 && hours % 24 === 0) {
    return { value: hours / 24, unit: 'days' };
  }
  return { value: hours, unit: 'hours' };
}

export function combineTimerToHours(value: number, unit: TimerUnit, fallback = 72): number {
  const raw = unit === 'days' ? Math.round(value * 24) : Math.round(value);
  return Math.max(1, Math.min(8760, Number.isFinite(raw) ? raw : fallback));
}
