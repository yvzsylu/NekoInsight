'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { type ChartData, seriesColor, toChartData } from '@/lib/report/chart-data';
import { formatCompact, formatValue } from '@/lib/report/format';
import type { BlockResult, ChartBlock } from '@/lib/report/schema';

const axisProps = { stroke: 'var(--muted-foreground)', fontSize: 12, tickLine: false, axisLine: false } as const;
const tooltipProps = {
  contentStyle: {
    background: 'var(--popover)',
    border: '1px solid var(--border)',
    borderRadius: 10,
    color: 'var(--popover-foreground)',
    fontSize: 12,
  },
  formatter: (value: unknown) => (typeof value === 'number' ? formatValue(value) : String(value ?? '–')),
};

export function ChartView({ block, result }: { block: ChartBlock; result: BlockResult }) {
  const data = toChartData(block, result);
  return (
    <div className="h-72 w-full" role="img" aria-label={block.title}>
      <ResponsiveContainer width="100%" height="100%">
        {renderChart(block, data)}
      </ResponsiveContainer>
    </div>
  );
}

function renderChart(block: ChartBlock, { rows, series }: ChartData) {
  const legend = series.length > 1 ? <Legend wrapperStyle={{ fontSize: 12 }} /> : null;
  const grid = <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />;
  const xAxis = <XAxis dataKey="x" {...axisProps} minTickGap={16} />;
  const yAxis = <YAxis {...axisProps} width={56} tickFormatter={(v: number) => formatCompact(v)} />;

  switch (block.chart) {
    case 'pie':
      return (
        <PieChart>
          <Tooltip {...tooltipProps} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Pie data={rows} dataKey={series[0]!} nameKey="x" innerRadius="55%" outerRadius="85%" paddingAngle={2}>
            {rows.map((_, i) => <Cell key={i} fill={seriesColor(i)} stroke="var(--card)" />)}
          </Pie>
        </PieChart>
      );
    case 'line':
      return (
        <LineChart data={rows}>
          {grid}
          {xAxis}
          {yAxis}
          <Tooltip {...tooltipProps} />
          {legend}
          {series.map((s, i) => (
            <Line key={s} dataKey={s} type="monotone" stroke={seriesColor(i)} strokeWidth={2} dot={rows.length <= 24} />
          ))}
        </LineChart>
      );
    case 'area':
      return (
        <AreaChart data={rows}>
          {grid}
          {xAxis}
          {yAxis}
          <Tooltip {...tooltipProps} />
          {legend}
          {series.map((s, i) => (
            <Area key={s} dataKey={s} type="monotone" stroke={seriesColor(i)} fill={seriesColor(i)} fillOpacity={0.15} />
          ))}
        </AreaChart>
      );
    case 'bar':
    case 'stacked_bar':
      return (
        <BarChart data={rows}>
          {grid}
          {xAxis}
          {yAxis}
          <Tooltip {...tooltipProps} cursor={{ fill: 'var(--muted)' }} />
          {legend}
          {series.map((s, i) => (
            <Bar
              key={s}
              dataKey={s}
              fill={seriesColor(i)}
              radius={block.chart === 'bar' ? [4, 4, 0, 0] : 0}
              stackId={block.chart === 'stacked_bar' ? 'stack' : undefined}
            />
          ))}
        </BarChart>
      );
  }
}
