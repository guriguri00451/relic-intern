import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart'
import { formatScore, formatSungAt, type ChartPoint } from './dashboardData'

const chartConfig = {
  effectiveScore: { label: '実質スコア', color: 'var(--primary)' },
} satisfies ChartConfig

function TrendTooltip({ active, payload }: { active?: boolean; payload?: { payload: ChartPoint }[] }) {
  const point = active ? payload?.[0]?.payload : undefined
  if (!point) return null
  return (
    <div className="rounded-lg bg-background px-3 py-2 text-xs shadow-md ring-1 ring-foreground/10">
      <p className="font-medium">{point.songTitle}</p>
      <p className="text-muted-foreground">{formatSungAt(point.sungAt)}</p>
      <p className="font-mono tabular-nums">実質スコア {formatScore(point.effectiveScore)}</p>
    </div>
  )
}

export function ScoreTrendChart({ points }: { points: ChartPoint[] }) {
  return (
    <ChartContainer config={chartConfig} className="h-64 w-full lg:h-80" role="img" aria-label="実質スコアの推移グラフ">
      <LineChart data={points} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="sungAt" tickFormatter={formatSungAt} minTickGap={32} tickLine={false} axisLine={false} />
        <YAxis domain={['auto', 'auto']} width={36} tickFormatter={(v: number) => v.toFixed(0)} tickLine={false} axisLine={false} />
        <ChartTooltip content={<TrendTooltip />} />
        <Line dataKey="effectiveScore" type="monotone" stroke="var(--color-effectiveScore)" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
      </LineChart>
    </ChartContainer>
  )
}
