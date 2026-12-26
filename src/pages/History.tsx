import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Search, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Input } from '@/components/ui/input'
import {
  buildHistoryRows,
  filterRowsByTitle,
  formatDateTime,
  formatScore,
  songPath,
  type HistoryRow,
} from '@/components/history/historyData'
import type { ScoreRow, SessionRow } from '@/lib/database.types'
import { repository } from '@/lib/repository'

interface LoadedData {
  sessions: SessionRow[]
  scores: ScoreRow[]
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '不明なエラーが発生しました'
}

export function History() {
  const [data, setData] = useState<LoadedData | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [sessions, scores] = await Promise.all([repository.listSessions(), repository.listScores()])
      setData({ sessions, scores })
      setLoadError(null)
    } catch (error) {
      setLoadError(errorMessage(error))
    }
  }, [])

  // 初回取得。load は await の後で setState するため、effect 本体では同期的に state を触らない
  useEffect(() => {
    queueMicrotask(() => void load())
  }, [load])

  const rows = useMemo(() => (data ? buildHistoryRows(data.sessions, data.scores) : []), [data])
  const visibleRows = useMemo(() => filterRowsByTitle(rows, query), [rows, query])

  async function handleDelete(row: HistoryRow) {
    if (!window.confirm(`「${row.songTitle}」の記録を削除しますか？この操作は取り消せません。`)) return
    setDeletingId(row.id)
    setDeleteError(null)
    try {
      await repository.deleteScore(row.id)
      // 削除で補正値も変わるため、一覧全体を取り直して再計算する
      await load()
    } catch (error) {
      setDeleteError(errorMessage(error))
    } finally {
      setDeletingId(null)
    }
  }

  if (loadError) {
    return (
      <div className="space-y-3">
        <PageHeader title="履歴" />
        <p role="alert" className="text-destructive">{loadError}</p>
        <Button variant="outline" onClick={() => void load()}>再読み込み</Button>
      </div>
    )
  }
  if (!data) return <p className="py-16 text-center text-sm text-muted-foreground">読み込み中…</p>

  return (
    <div className="space-y-6">
      <PageHeader title="履歴" meta={rows.length > 0 ? `${rows.length}曲の記録` : undefined} />
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          placeholder="曲名で絞り込み"
          aria-label="曲名で絞り込み"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="h-11 rounded-full bg-muted pl-10 border-transparent"
        />
      </div>
      {deleteError && <p role="alert" className="text-sm text-destructive">{deleteError}</p>}
      {rows.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">まだ記録がありません</p>
      ) : visibleRows.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">該当する記録がありません</p>
      ) : (
        <ul className="divide-y border-y lg:grid lg:grid-cols-2 lg:gap-x-10 lg:divide-y-0 lg:border-y-0">
          {visibleRows.map((row) => (
            <li key={row.id} className="flex items-center gap-4 py-4 lg:border-b">
              <div className="min-w-0 flex-1 space-y-1">
                <Link to={songPath(row.songTitle)} className="block truncate font-semibold underline-offset-4 hover:underline">
                  {row.songTitle}
                </Link>
                <p className="truncate text-xs text-muted-foreground">
                  {formatDateTime(row.sungAt)}・{row.modeLabel}
                  {row.storeName ? `・${row.storeName}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="score text-3xl text-primary" title="実質スコア">{formatScore(row.effectiveScore)}</span>
                <span className="text-[0.6875rem] text-muted-foreground">
                  素点 <span className="tabular-nums">{formatScore(row.rawScore)}</span>
                </span>
              </div>
              <Button
                variant="ghost"
                size="icon-lg"
                className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                disabled={deletingId !== null}
                onClick={() => void handleDelete(row)}
                aria-label={`${row.songTitle}の記録を削除`}
              >
                {deletingId === row.id ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Trash2 />}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
