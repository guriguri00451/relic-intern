import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScoreTrendChart } from '@/components/dashboard/ScoreTrendChart'
import {
  buildChartPoints,
  buildSongBests,
  computeEffectiveScores,
  findLatestSession,
  formatScore,
  toScoreInputs,
  toSessionInputs,
} from '@/components/dashboard/dashboardData'
import { describeSessionOffset, sessionOffset } from '@/lib/correction'
import type { ScoreRow, SessionRow } from '@/lib/database.types'
import { repository } from '@/lib/repository'
import { cn } from '@/lib/utils'

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; sessions: SessionRow[]; scores: ScoreRow[] }

function StartSessionButton({ className }: { className?: string }) {
  return (
    <Link to="/sessions/new" className={cn(buttonVariants({ size: 'lg' }), 'h-14 w-full text-base lg:w-auto lg:px-8', className)}>
      来店を始める
    </Link>
  )
}

export function Dashboard() {
  const [state, setState] = useState<LoadState>({ status: 'loading' })

  useEffect(() => {
    let isCancelled = false
    Promise.all([repository.listSessions(), repository.listScores()])
      .then(([sessions, scores]) => {
        if (!isCancelled) setState({ status: 'ready', sessions, scores })
      })
      .catch((error: unknown) => {
        if (isCancelled) return
        setState({ status: 'error', message: error instanceof Error ? error.message : 'データの取得に失敗しました' })
      })
    return () => {
      isCancelled = true
    }
  }, [])

  const view = useMemo(() => {
    if (state.status !== 'ready') return null
    const sessionInputs = toSessionInputs(state.sessions)
    const scoreInputs = toScoreInputs(state.scores)
    const entries = computeEffectiveScores(sessionInputs, scoreInputs)
    const latest = findLatestSession(state.sessions)
    return {
      points: buildChartPoints(entries),
      bests: buildSongBests(entries),
      latest,
      latestOffsetText: latest
        ? describeSessionOffset(sessionOffset(latest.id, sessionInputs, scoreInputs))
        : null,
    }
  }, [state])

  if (state.status === 'loading') {
    return <p role="status" className="text-muted-foreground">読み込み中…</p>
  }
  if (state.status === 'error' || !view) {
    return <p role="alert" className="text-destructive">{state.status === 'error' ? state.message : ''}</p>
  }
  if (state.scores.length === 0) {
    return (
      <div className="flex flex-col items-center gap-6 py-16 text-center">
        <h1 className="text-xl font-semibold">最初の来店を記録しよう</h1>
        <p className="text-muted-foreground">カラオケの点数を記録すると、ここに推移が表示されるよ。</p>
        <StartSessionButton className="max-w-sm" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <StartSessionButton />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader><CardTitle>実質スコアの推移（直近30件）</CardTitle></CardHeader>
          <CardContent><ScoreTrendChart points={view.points} /></CardContent>
        </Card>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader><CardTitle>自己ベスト</CardTitle></CardHeader>
            <CardContent>
              <ol className="flex flex-col gap-3">
                {view.bests.map((best) => (
                  <li key={best.songTitle} className="flex items-baseline justify-between gap-3">
                    <Link to={`/songs/${encodeURIComponent(best.songTitle)}`} className="min-w-0 truncate underline-offset-4 hover:underline">
                      {best.songTitle}
                    </Link>
                    <span className="shrink-0 text-right">
                      <span className="font-mono text-lg font-bold tabular-nums text-primary">{formatScore(best.effectiveScore)}</span>
                      <span className="ml-2 font-mono text-xs tabular-nums text-muted-foreground">素点 {formatScore(best.rawScore)}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
          {view.latest && (
            <Card>
              <CardHeader><CardTitle>直近の調子</CardTitle></CardHeader>
              <CardContent className="flex flex-col gap-2">
                <p>{view.latestOffsetText}</p>
                <Link to={`/sessions/${view.latest.id}`} className="text-sm text-primary underline-offset-4 hover:underline">
                  この来店を見る
                </Link>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
