import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart'
import { formatScore, formatSungAt, type ChartPoint } from './dashboardData'

const chartConfig = {
  effectiveScore: { label: '実質スコア', color: 'var(--primary)' },
} satisfies ChartConfig

const GRADIENT_ID = 'trend-fill'

function TrendTooltip({ active, payload }: { active?: boolean; payload?: { payload: ChartPoint }[] }) {
  const point = active ? payload?.[0]?.payload : undefined
  if (!point) return null
  return (
    <div className="min-w-36 rounded-xl bg-foreground px-3 py-2.5 text-xs text-background shadow-lg">
      <p className="truncate font-medium">{point.songTitle}</p>
      <p className="text-background/60">{formatSungAt(point.sungAt)}</p>
      <p className="score mt-1.5 text-2xl">{formatScore(point.effectiveScore)}</p>
    </div>
  )
}

export function ScoreTrendChart({ points }: { points: ChartPoint[] }) {
  return (
    <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full lg:h-80" role="img" aria-label="実質スコアの推移グラフ">
      <AreaChart data={points} margin={{ left: 0, right: 8, top: 12, bottom: 0 }}>
        <defs>
          <linearGradient id={GRADIENT_ID} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-effectiveScore)" stopOpacity={0.22} />
            <stop offset="100%" stopColor="var(--color-effectiveScore)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 4" />
        <XAxis dataKey="sungAt" tickFormatter={formatSungAt} minTickGap={32} tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis domain={['auto', 'auto']} width={32} tickFormatter={(v: number) => v.toFixed(0)} tickLine={false} axisLine={false} />
        <ChartTooltip cursor={{ stroke: 'var(--border)', strokeWidth: 1 }} content={<TrendTooltip />} />
        <Area
          dataKey="effectiveScore"
          type="monotone"
          stroke="var(--color-effectiveScore)"
          strokeWidth={2.5}
          fill={`url(#${GRADIENT_ID})`}
          dot={{ r: 3, fill: 'var(--background)', strokeWidth: 2 }}
          activeDot={{ r: 5, fill: 'var(--color-effectiveScore)', stroke: 'var(--background)', strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </AreaChart>
    </ChartContainer>
  )
}
