import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import { Card } from '@/components/ui/card'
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
  decodeSongTitle,
  formatScore,
} from '@/components/history/historyData'
import type { ScoreRow, SessionRow } from '@/lib/database.types'
import { repository } from '@/lib/repository'

const chartConfig = {
  effectiveScore: { label: '実質スコア', color: 'var(--chart-1)' },
  rawScore: { label: '素点', color: 'var(--muted-foreground)' },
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
  if (!data) return <p className="text-muted-foreground">読み込み中…</p>
  if (!stats) {
    return (
      <div className="space-y-3">
        <p className="text-muted-foreground">この曲の記録がありません</p>
        <Link to="/history" className="text-primary hover:underline">履歴へ</Link>
      </div>
    )
  }

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-[18rem_1fr] lg:gap-6 lg:space-y-0">
      <div className="grid grid-cols-3 gap-3 lg:grid-cols-1 lg:content-start">
        <Card className="gap-1 p-4">
          <div className="text-xs text-muted-foreground">自己ベスト（実質）</div>
          <div className="font-mono text-xl font-bold text-primary tabular-nums">{formatScore(stats.bestEffective)}</div>
        </Card>
        <Card className="gap-1 p-4">
          <div className="text-xs text-muted-foreground">自己ベスト（素点）</div>
          <div className="font-mono text-xl font-bold tabular-nums">{formatScore(stats.bestRaw)}</div>
        </Card>
        <Card className="gap-1 p-4">
          <div className="text-xs text-muted-foreground">歌った回数</div>
          <div className="font-mono text-xl font-bold tabular-nums">{stats.count}回</div>
        </Card>
      </div>
      <ChartContainer config={chartConfig} className="h-72 w-full">
        <LineChart data={points} margin={{ left: 0, right: 12, top: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="dateLabel" tickLine={false} />
          <YAxis domain={['auto', 'auto']} width={36} tickLine={false} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <ChartLegend content={<ChartLegendContent />} />
          <Line dataKey="effectiveScore" type="monotone" stroke="var(--color-effectiveScore)" strokeWidth={2} />
          <Line dataKey="rawScore" type="monotone" stroke="var(--color-rawScore)" strokeWidth={2} />
        </LineChart>
      </ChartContainer>
    </div>
  )
}

export function SongDetail() {
  const { songTitle: param } = useParams()
  const songTitle = decodeSongTitle(param)

  if (songTitle === null) {
    return (
      <div className="space-y-3">
        <p>曲が見つかりません</p>
        <Link to="/history" className="text-primary hover:underline">履歴へ</Link>
      </div>
    )
  }
  return (
    <div className="space-y-4">
      <h1 className="break-words text-xl font-semibold">{songTitle}</h1>
      <SongDetailBody songTitle={songTitle} />
    </div>
  )
}
