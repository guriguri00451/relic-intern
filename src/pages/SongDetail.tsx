import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import { ChevronLeft } from 'lucide-react'
import { PageHeader, SectionHeading } from '@/components/layout/PageHeader'
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import {
  buildSongSeries,
  computeSongStats,
  formatScore,
} from '@/components/history/historyData'
import type { ScoreRow, SessionRow } from '@/lib/database.types'
import { repository } from '@/lib/repository'
import { cn } from '@/lib/utils'

const chartConfig = {
  effectiveScore: { label: '実質スコア', color: 'var(--chart-1)' },
  rawScore: { label: '素点', color: 'var(--chart-2)' },
} satisfies ChartConfig

function SongDetailBody({ songTitle }: { songTitle: string }) {
  const [data, setData] = useState<{ sessions: SessionRow[]; scores: ScoreRow[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isCancelled = false
    Promise.all([repository.listSessions(), repository.listScores()])
      .then(([sessions, scores]) => {
        if (!isCancelled) setData({ sessions, scores })
      })
      .catch((e: unknown) => {
        if (!isCancelled) setError(e instanceof Error ? e.message : '不明なエラーが発生しました')
      })
    return () => {
      isCancelled = true
    }
  }, [])

  const points = useMemo(
    () => (data ? buildSongSeries(songTitle, data.sessions, data.scores) : []),
    [data, songTitle],
  )
  const stats = useMemo(() => computeSongStats(points), [points])

  if (error) return <p role="alert" className="text-destructive">{error}</p>
  if (!data) return <p className="py-16 text-center text-sm text-muted-foreground">読み込み中…</p>
  if (!stats) {
    return (
      <div className="space-y-3">
        <p className="text-muted-foreground">この曲の記録がありません</p>
        <Link to="/history" className="text-primary hover:underline">履歴へ</Link>
      </div>
    )
  }

  return (
    <div className="space-y-10">
      <dl className="grid grid-cols-3 divide-x rounded-2xl bg-muted py-5">
        <Stat label="自己ベスト（実質）" isAccent>{formatScore(stats.bestEffective)}</Stat>
        <Stat label="自己ベスト（素点）">{formatScore(stats.bestRaw)}</Stat>
        <Stat label="歌った回数">{stats.count}回</Stat>
      </dl>
      <section>
        <SectionHeading>点数の推移</SectionHeading>
        <ChartContainer config={chartConfig} className="aspect-auto h-72 w-full lg:h-80">
          <LineChart data={points} margin={{ left: 0, right: 12, top: 8 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 4" />
            <XAxis dataKey="dateLabel" tickLine={false} axisLine={false} tickMargin={8} />
            <YAxis domain={['auto', 'auto']} width={32} tickLine={false} axisLine={false} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Line dataKey="rawScore" type="monotone" stroke="var(--color-rawScore)" strokeWidth={2} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
            <Line
              dataKey="effectiveScore"
              type="monotone"
              stroke="var(--color-effectiveScore)"
              strokeWidth={2.5}
              dot={{ r: 3, fill: 'var(--background)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ChartContainer>
      </section>
    </div>
  )
}

function Stat({ label, isAccent = false, children }: { label: string; isAccent?: boolean; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 px-2 text-center">
      <dt className="text-[0.6875rem] leading-tight text-muted-foreground">{label}</dt>
      <dd className={cn('score text-3xl lg:text-4xl', isAccent && 'text-primary')}>{children}</dd>
    </div>
  )
}

export function SongDetail() {
  // useParams は既にデコード済みの値を返すため、再デコードしない（% を含む曲名が壊れる）
  const { songTitle } = useParams()

  if (songTitle === undefined) return <p>曲が見つかりません</p>
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <Link to="/history" className="-ml-1 inline-flex items-center gap-0.5 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft aria-hidden className="size-4" />
          履歴
        </Link>
        <PageHeader title={songTitle} />
      </div>
      <SongDetailBody songTitle={songTitle} />
    </div>
  )
}
