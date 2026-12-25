'use client';

import { ResponsiveContainer, LineChart, Line, Tooltip, YAxis } from 'recharts';
import type { ServerStatsPoint } from '@/hooks/server/manage';

export interface SparklineSeries {
  dataKey: keyof ServerStatsPoint;
  name: string;
  color: string;
}

interface InlineTooltipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{ name?: string; value?: number | string; color?: string; dataKey?: string }>;
  unit: string;
}

function InlineTooltip({ active, payload, unit }: InlineTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-line-card bg-surface-3 px-2 py-1 text-[10px] shadow-xl">
      {payload.map((item) => (
        <div key={item.dataKey || item.name} className="flex items-center justify-between gap-2 text-fg-secondary">
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: item.color }} />
            {item.name}
          </span>
          <strong className="font-mono font-semibold text-foreground">
            {Number(item.value ?? 0).toFixed(unit === '%' ? 1 : 2)} {unit}
          </strong>
        </div>
      ))}
    </div>
  );
}

interface InlineMetricSparklineProps {
  data: ServerStatsPoint[];
  series: SparklineSeries[];
  unit: string;
  maxDomain?: number;
  isFlat?: boolean;
  flatValues?: Partial<Record<keyof ServerStatsPoint, number>>;
}

function makeFlatPoint(
  ts: number,
  flatValues?: Partial<Record<keyof ServerStatsPoint, number>>
): ServerStatsPoint {
  return {
    time: '',
    ts,
    cpu: flatValues?.cpu ?? 0,
    memoryMb: flatValues?.memoryMb ?? 0,
    diskMb: flatValues?.diskMb ?? 0,
    rxBytes: flatValues?.rxBytes ?? 0,
    txBytes: flatValues?.txBytes ?? 0,
    rxRateKb: flatValues?.rxRateKb ?? 0,
    txRateKb: flatValues?.txRateKb ?? 0,
  };
}

export function InlineMetricSparkline({
  data,
  series,
  unit,
  maxDomain,
  isFlat = false,
  flatValues,
}: InlineMetricSparklineProps) {
  const chartData =
    isFlat || data.length === 0
      ? [makeFlatPoint(0, flatValues), makeFlatPoint(1, flatValues)]
      : data.length === 1
      ? [data[0], { ...data[0], ts: data[0].ts + 1 }]
      : data;

  const hasPositiveValue = chartData.some((point) =>
    series.some((s) => Number(point[s.dataKey] ?? 0) > 0)
  );
  const yDomain: [number | 'auto', number | 'auto'] = maxDomain
    ? [0, maxDomain]
    : hasPositiveValue
    ? ['auto', 'auto']
    : [0, 1];

  return (
    <div className="h-[52px] w-[108px] shrink-0 sm:w-[96px] xl:w-[88px] 2xl:w-[116px]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} accessibilityLayer={false} margin={{ top: 4, right: 2, left: 2, bottom: 4 }}>
          <YAxis hide domain={yDomain} />
          <Tooltip content={<InlineTooltip unit={unit} />} cursor={{ stroke: 'var(--chart-grid)', strokeWidth: 1 }} />
          {series.map((s) => (
            <Line
              key={String(s.dataKey)}
              type="monotone"
              dataKey={s.dataKey}
              name={s.name}
              stroke={s.color}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
