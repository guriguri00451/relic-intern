import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { Camera, ChevronLeft, Flag, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHeader, SectionHeading } from '@/components/layout/PageHeader'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  buildSongRows,
  formatScore,
  parseScoreInput,
  songPath,
  toScoreInput,
  toSessionInput,
  uniqueSongTitles,
} from '@/components/session/sessionView'
import { describeSessionOffset, sessionOffset } from '@/lib/correction'
import type { ScoreRow, SessionRow } from '@/lib/database.types'
import { repository } from '@/lib/repository'
import { analyzeScoreImage, type ScoreImageAnalysis } from '@/lib/scoreImageAnalysis'
import { getScoringMode, type ScoringModeId } from '@/lib/scoringModes'
import { cn } from '@/lib/utils'

/** 来店開始画面で読み取った1曲目を、入力欄の初期値として受け取る（navigate の state 経由） */
export interface SessionDetailPrefill {
  songTitle: string | null
  rawScore: number | null
}

type PhotoState =
  | { phase: 'idle' }
  | { phase: 'reading' }
  | { phase: 'error'; message: string }
  | { phase: 'read'; warnings: string[] }

type LoadState =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'notFound' }
  | { phase: 'ready' }

function scoringModeLabel(id: string): string {
  try {
    return getScoringMode(id as ScoringModeId).label
  } catch {
    return id
  }
}

function photoWarnings(
  result: ScoreImageAnalysis,
  sessionMode: string,
): string[] {
  const warnings: string[] = []
  if (!result.songTitle) warnings.push('曲名を読み取れませんでした。入力してください。')
  if (result.rawScore === null) warnings.push('点数を読み取れませんでした。入力してください。')
  // 補正はセッションのモード前提なので、別モードの写真を取り込むと補正がずれる
  if (result.scoringMode && result.scoringMode !== sessionMode) {
    warnings.push(`写真の採点モード（${scoringModeLabel(result.scoringMode)}）がこの来店のモードと違います。`)
  }
  return warnings
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

// location.state は履歴から復元されることもあり形を保証できないので、使う前に確かめる
function readPrefill(state: unknown): SessionDetailPrefill | null {
  if (typeof state !== 'object' || state === null) return null
  const { songTitle, rawScore } = state as Record<string, unknown>
  return {
    songTitle: typeof songTitle === 'string' ? songTitle : null,
    rawScore: typeof rawScore === 'number' ? rawScore : null,
  }
}

// id が変わったら状態ごと作り直す（effect 内で loading に戻す setState を避けるため key で分離）
export function SessionDetail() {
  const { id = '' } = useParams()
  const location = useLocation()
  return <SessionDetailContent key={id} id={id} prefill={readPrefill(location.state)} />
}

function SessionDetailContent({ id, prefill }: { id: string; prefill: SessionDetailPrefill | null }) {
  const [load, setLoad] = useState<LoadState>({ phase: 'loading' })
  const [session, setSession] = useState<SessionRow | null>(null)
  const [allSessions, setAllSessions] = useState<SessionRow[]>([])
  const [allScores, setAllScores] = useState<ScoreRow[]>([])
  const [songTitle, setSongTitle] = useState(prefill?.songTitle ?? '')
  const [scoreText, setScoreText] = useState(prefill?.rawScore?.toString() ?? '')
  const [photo, setPhoto] = useState<PhotoState>({ phase: 'idle' })
  const photoInputRef = useRef<HTMLInputElement>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isEnding, setIsEnding] = useState(false)

  useEffect(() => {
    let isCurrent = true
    Promise.all([repository.getSession(id), repository.listSessions(), repository.listScores()])
      .then(([found, sessions, scores]) => {
        if (!isCurrent) return
        setSession(found)
        setAllSessions(sessions)
        setAllScores(scores)
        setLoad(found ? { phase: 'ready' } : { phase: 'notFound' })
      })
      .catch((error: unknown) => {
        if (!isCurrent) return
        setLoad({ phase: 'error', message: errorMessage(error, '読み込みに失敗しました') })
      })
    return () => {
      isCurrent = false
    }
  }, [id])

  const sessionInputs = useMemo(() => allSessions.map(toSessionInput), [allSessions])
  const scoreInputs = useMemo(() => allScores.map(toScoreInput), [allScores])
  const rows = useMemo(
    () => buildSongRows(id, sessionInputs, scoreInputs),
    [id, sessionInputs, scoreInputs],
  )
  const songTitles = useMemo(() => uniqueSongTitles(scoreInputs), [scoreInputs])

  if (load.phase === 'loading') {
    return (
      <p role="status" className="py-16 text-center text-sm text-muted-foreground">
        読み込み中…
      </p>
    )
  }
  if (load.phase === 'error') {
    return (
      <p role="alert" className="text-sm text-destructive">
        {load.message}
      </p>
    )
  }
  if (load.phase === 'notFound' || !session) {
    return (
      <div className="space-y-3">
        <p>来店が見つかりません</p>
        <Link to="/" className="text-sm text-primary underline-offset-4 hover:underline">
          ダッシュボードへ戻る
        </Link>
      </div>
    )
  }

  const isOngoing = session.ended_at === null

  async function handleAddScore(event: FormEvent) {
    event.preventDefault()
    const title = songTitle.trim()
    if (!title) {
      setFormError('曲名を入力してください')
      return
    }
    const parsed = parseScoreInput(scoreText)
    if ('error' in parsed) {
      setFormError(parsed.error)
      return
    }
    setIsSubmitting(true)
    setFormError(null)
    try {
      const added = await repository.addScore({
        session_id: id,
        song_title: title,
        raw_score: parsed.value,
      })
      setAllScores((current) => [...current, added])
      setSongTitle('')
      setScoreText('')
      setPhoto({ phase: 'idle' })
    } catch (error) {
      setFormError(errorMessage(error, '記録の追加に失敗しました'))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const image = event.target.files?.[0]
    // 同じ写真を続けて選んでも change が発火するよう、選択状態をすぐ消す
    event.target.value = ''
    if (!image || !session) return
    setPhoto({ phase: 'reading' })
    setFormError(null)
    try {
      const result = await analyzeScoreImage(image)
      if (result.songTitle) setSongTitle(result.songTitle)
      setScoreText(result.rawScore?.toString() ?? '')
      setPhoto({ phase: 'read', warnings: photoWarnings(result, session.scoring_mode) })
    } catch (error) {
      setPhoto({ phase: 'error', message: errorMessage(error, '写真の読み取りに失敗しました') })
    }
  }

  async function handleEnd() {
    if (!window.confirm('この来店を終了しますか？終了すると曲を追加できません。')) return
    setIsEnding(true)
    setFormError(null)
    try {
      const ended = await repository.endSession(id)
      setSession(ended)
      setAllSessions((current) => current.map((s) => (s.id === ended.id ? ended : s)))
    } catch (error) {
      setFormError(errorMessage(error, '来店の終了に失敗しました'))
    } finally {
      setIsEnding(false)
    }
  }

  const offsetText = describeSessionOffset(sessionOffset(id, sessionInputs, scoreInputs))

  const effectiveLabel = isOngoing ? '暫定' : '実質'
  const sessionMeta = [
    scoringModeLabel(session.scoring_mode),
    session.machine_model,
    new Date(session.started_at).toLocaleString('ja-JP', { dateStyle: 'medium', timeStyle: 'short' }),
  ]
    .filter(Boolean)
    .join(' / ')

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <PageHeader
        title={session.store_name || '来店'}
        meta={sessionMeta}
        action={<SessionStatusBadge isOngoing={isOngoing} />}
      />

      {!isOngoing && (
        <section aria-label="この来店の調子" className="rounded-3xl bg-primary px-6 py-6 text-primary-foreground">
          <p className="text-sm text-white/80">この日の調子</p>
          <p className="mt-2 text-2xl font-bold tracking-tight [word-break:auto-phrase]">{offsetText}</p>
        </section>
      )}

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-10">
        {isOngoing && (
          <section className="space-y-4 rounded-3xl bg-muted p-5 lg:self-start">
            <h2 className="text-base font-semibold">曲を追加</h2>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              aria-label="採点画面の写真"
              className="hidden"
              onChange={(event) => void handlePhotoChange(event)}
            />
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full rounded-2xl border-dashed border-input"
              disabled={photo.phase === 'reading'}
              onClick={() => photoInputRef.current?.click()}
            >
              <Camera aria-hidden />
              {photo.phase === 'reading' ? '読み取り中…' : '写真から読み取る'}
            </Button>
            {photo.phase === 'error' && (
              <p role="alert" className="text-sm text-destructive">
                {photo.message}
              </p>
            )}
            {photo.phase === 'read' && (
              <div role="status" className="space-y-1 rounded-xl bg-background p-3 text-sm">
                <p>読み取った内容を確認して「追加」を押してください。</p>
                {photo.warnings.map((warning) => (
                  <p key={warning} className="text-destructive">
                    {warning}
                  </p>
                ))}
              </div>
            )}
            <form onSubmit={(event) => void handleAddScore(event)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="song-title">曲名</Label>
                <Input
                  id="song-title"
                  list="song-titles"
                  value={songTitle}
                  maxLength={100}
                  onChange={(event) => setSongTitle(event.target.value)}
                  className="h-12 text-base"
                />
                <datalist id="song-titles">
                  {songTitles.map((title) => (
                    <option key={title} value={title} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-2">
                <Label htmlFor="raw-score">点数（0〜100）</Label>
                <Input
                  id="raw-score"
                  inputMode="decimal"
                  value={scoreText}
                  onChange={(event) => setScoreText(event.target.value)}
                  className="score h-16 text-4xl md:text-4xl"
                  placeholder="93.457"
                />
              </div>
              {formError && (
                <p role="alert" className="text-sm text-destructive">
                  {formError}
                </p>
              )}
              <Button type="submit" size="lg" className="h-14 w-full rounded-2xl" disabled={isSubmitting}>
                {isSubmitting ? '追加中…' : '追加'}
              </Button>
            </form>
          </section>
        )}

        <section className={isOngoing ? undefined : 'lg:col-span-2'}>
          <SectionHeading aside={rows.length > 0 ? `${rows.length}曲` : undefined}>曲一覧</SectionHeading>
          {rows.length === 0 ? (
            <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">まだ記録がありません。</p>
          ) : (
            <ul className="divide-y border-y">
              {rows.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 py-3.5">
                  <div className="min-w-0 space-y-1.5">
                    <Link
                      to={songPath(row.songTitle)}
                      className="block truncate font-semibold underline-offset-4 hover:underline"
                    >
                      {row.songTitle}
                    </Link>
                    {!isOngoing && row.isBest && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                        <Trophy aria-hidden className="size-3" />
                        補正込みで自己ベスト更新！
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {/* 読み上げは「暫定 93.46」を1まとまりで、見た目はラベルを小さく数字を大きく分ける */}
                    <div>
                      <span className="sr-only">{`${effectiveLabel} ${formatScore(row.effective)}`}</span>
                      <span aria-hidden className="flex items-baseline gap-1.5">
                        <span className="text-xs text-muted-foreground">{effectiveLabel}</span>
                        <span className={cn('score text-3xl', !isOngoing && 'text-primary')}>{formatScore(row.effective)}</span>
                      </span>
                    </div>
                    <div className="text-[0.6875rem] text-muted-foreground tabular-nums">
                      素点 {formatScore(row.rawScore)}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-6">
            {isOngoing ? (
              <Button
                variant="outline"
                size="lg"
                className="w-full rounded-2xl"
                disabled={isEnding}
                onClick={() => void handleEnd()}
              >
                <Flag aria-hidden />
                {isEnding ? '終了中…' : '終了'}
              </Button>
            ) : (
              <Link to="/" className="inline-flex items-center gap-0.5 text-sm font-medium text-primary underline-offset-4 hover:underline">
                <ChevronLeft aria-hidden className="size-4" />
                ダッシュボードへ戻る
              </Link>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

function SessionStatusBadge({ isOngoing }: { isOngoing: boolean }) {
  if (!isOngoing) {
    return <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">終了</span>
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
      <span aria-hidden className="size-1.5 rounded-full bg-primary motion-safe:animate-pulse" />
      進行中
    </span>
  )
}
