import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { buttonVariants } from '@/components/ui/button'
import { Mic } from 'lucide-react'
import { PageHeader, SectionHeading } from '@/components/layout/PageHeader'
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

const latestDateFormat = new Intl.DateTimeFormat('ja-JP', { month: 'long', day: 'numeric', weekday: 'short' })

function StartSessionButton({ className }: { className?: string }) {
  return (
    <Link
      to="/sessions/new"
      className={cn(
        buttonVariants({ size: 'lg' }),
        'h-14 w-full rounded-2xl bg-foreground text-base font-semibold hover:bg-foreground/85 lg:h-11 lg:w-auto lg:rounded-full lg:px-6',
        className,
      )}
    >
      <Mic aria-hidden className="size-5" />
      来店を始める
    </Link>
  )
}

function LatestSessionHero({ session, offsetText }: { session: SessionRow; offsetText: string }) {
  const place = session.store_name || '店舗名なし'
  return (
    <section
      aria-labelledby="latest-heading"
      className="relative overflow-hidden rounded-3xl bg-primary px-6 py-7 text-primary-foreground lg:px-8 lg:py-8"
    >
      {/* ロゴの折れ線をモチーフにした背景。情報ではないので読み上げ対象外 */}
      <svg aria-hidden viewBox="0 0 400 120" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full text-white/12">
        <path d="M0 100 C 60 100, 90 40, 150 55 S 250 95, 300 50 S 370 10, 400 15" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
      </svg>
      <div className="relative space-y-3">
        <h2 id="latest-heading" className="text-sm font-medium text-white/80">直近の調子</h2>
        <p className="text-2xl font-bold leading-snug tracking-tight [word-break:auto-phrase] lg:text-3xl">{offsetText}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-sm text-white/80">
          <span>{latestDateFormat.format(new Date(session.started_at))}（{place}）</span>
          <Link
            to={`/sessions/${session.id}`}
            className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 font-medium text-white transition-colors hover:bg-white/25 focus-visible:ring-3 focus-visible:ring-white/60 focus-visible:outline-none"
          >
            この来店を見る
          </Link>
        </div>
      </div>
    </section>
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
    return <p role="status" className="py-16 text-center text-sm text-muted-foreground">読み込み中…</p>
  }
  if (state.status === 'error' || !view) {
    return <p role="alert" className="text-destructive">{state.status === 'error' ? state.message : ''}</p>
  }
  if (state.scores.length === 0) {
    return (
      <div className="mx-auto flex max-w-sm flex-col items-center gap-5 py-16 text-center">
        <img src="/logo-mark.png" alt="" className="size-20" />
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">最初の来店を記録しよう</h1>
          <p className="text-muted-foreground">カラオケの点数を記録すると、ここに推移が表示されるよ。</p>
        </div>
        <StartSessionButton className="lg:h-14 lg:w-full lg:rounded-2xl" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8 lg:gap-10">
      <div className="hidden lg:block">
        <PageHeader title="ダッシュボード" action={<StartSessionButton />} />
      </div>
      <div className="flex flex-col gap-4">
        {view.latest && view.latestOffsetText && (
          <LatestSessionHero session={view.latest} offsetText={view.latestOffsetText} />
        )}
        <StartSessionButton className="lg:hidden" />
      </div>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-12">
        <section>
          <SectionHeading aside="直近30件">実質スコアの推移</SectionHeading>
          <ScoreTrendChart points={view.points} />
        </section>
        <section>
          <SectionHeading aside="実質スコア順">自己ベスト</SectionHeading>
          <ol className="divide-y border-y">
            {view.bests.map((best, index) => (
              <li key={best.songTitle} className="flex items-center gap-3 py-3">
                <span aria-hidden className={cn('score w-6 shrink-0 text-lg text-muted-foreground', index === 0 && 'text-primary')}>
                  {index + 1}
                </span>
                <Link
                  to={`/songs/${encodeURIComponent(best.songTitle)}`}
                  className="min-w-0 flex-1 truncate font-medium underline-offset-4 hover:underline"
                >
                  {best.songTitle}
                </Link>
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  <span className="score text-2xl text-primary">{formatScore(best.effectiveScore)}</span>
                  <span className="text-[0.6875rem] text-muted-foreground tabular-nums">素点 {formatScore(best.rawScore)}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  )
}
