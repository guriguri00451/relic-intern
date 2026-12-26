import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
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
        <h1 className="text-xl font-semibold">履歴</h1>
        <p role="alert" className="text-destructive">{loadError}</p>
        <Button variant="outline" onClick={() => void load()}>再読み込み</Button>
      </div>
    )
  }
  if (!data) return <p className="text-muted-foreground">読み込み中…</p>

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">履歴</h1>
      <Input
        type="search"
        placeholder="曲名で絞り込み"
        aria-label="曲名で絞り込み"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {deleteError && <p role="alert" className="text-destructive">{deleteError}</p>}
      {rows.length === 0 ? (
        <p className="text-muted-foreground">まだ記録がありません</p>
      ) : visibleRows.length === 0 ? (
        <p className="text-muted-foreground">該当する記録がありません</p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {visibleRows.map((row) => (
            <li key={row.id}>
              <Card className="gap-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <Link to={songPath(row.songTitle)} className="min-w-0 break-words font-medium text-primary hover:underline">
                    {row.songTitle}
                  </Link>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={deletingId !== null}
                    onClick={() => void handleDelete(row)}
                    aria-label={`${row.songTitle}の記録を削除`}
                  >
                    {deletingId === row.id ? '削除中…' : '削除'}
                  </Button>
                </div>
                <div className="flex gap-6">
                  <div>
                    <div className="text-xs text-muted-foreground">実質</div>
                    <div className="font-mono text-2xl font-bold text-primary tabular-nums">{formatScore(row.effectiveScore)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">素点</div>
                    <div className="font-mono text-2xl font-bold tabular-nums">{formatScore(row.rawScore)}</div>
                  </div>
                </div>
                <div className="break-words text-xs text-muted-foreground">
                  {formatDateTime(row.sungAt)}・{row.modeLabel}
                  {row.storeName ? `・${row.storeName}` : ''}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
